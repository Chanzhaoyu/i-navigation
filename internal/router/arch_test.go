package router_test

import (
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"path/filepath"
	"strings"
	"testing"

	"github.com/Chanzhaoyu/i-navigation/internal/config"
	"github.com/Chanzhaoyu/i-navigation/internal/database"
	"github.com/Chanzhaoyu/i-navigation/internal/router"
)

const modulePrefix = "github.com/Chanzhaoyu/i-navigation/"

func repoRoot(t *testing.T) string {
	t.Helper()
	return filepath.Clean(filepath.Join("..", ".."))
}

func walkGoFiles(t *testing.T, root string, includeTests bool, fn func(relPath string, fset *token.FileSet, file *ast.File)) {
	t.Helper()
	fset := token.NewFileSet()
	for _, dir := range []string{"cmd", "internal"} {
		base := filepath.Join(root, dir)
		err := filepath.WalkDir(base, func(path string, d fs.DirEntry, walkErr error) error {
			if walkErr != nil {
				return walkErr
			}
			if d.IsDir() || !strings.HasSuffix(path, ".go") {
				return nil
			}
			if !includeTests && strings.HasSuffix(path, "_test.go") {
				return nil
			}
			rel, err := filepath.Rel(root, path)
			if err != nil {
				return err
			}
			rel = filepath.ToSlash(rel)
			file, err := parser.ParseFile(fset, path, nil, 0)
			if err != nil {
				t.Fatalf("parse %s: %v", rel, err)
			}
			fn(rel, fset, file)
			return nil
		})
		if err != nil {
			t.Fatalf("walk %s: %v", dir, err)
		}
	}
}

func TestPackageBoundaries(t *testing.T) {
	forbidden := map[string][]string{
		"internal/service/": {
			"github.com/gin-gonic/gin",
			modulePrefix + "internal/handler",
			modulePrefix + "internal/router",
		},
		"internal/handler/": {
			"gorm.io/gorm",
			modulePrefix + "internal/database",
			modulePrefix + "internal/seed",
			modulePrefix + "internal/router",
		},
		"internal/model/": {
			"github.com/gin-gonic/gin",
			modulePrefix + "internal/service",
			modulePrefix + "internal/handler",
			modulePrefix + "internal/router",
			modulePrefix + "internal/config",
		},
		"internal/config/": {
			"github.com/gin-gonic/gin",
			"gorm.io/gorm",
			modulePrefix + "internal/",
		},
	}

	walkGoFiles(t, repoRoot(t), false, func(rel string, _ *token.FileSet, file *ast.File) {
		for prefix, banned := range forbidden {
			if !strings.HasPrefix(rel, prefix) {
				continue
			}
			for _, imp := range file.Imports {
				path := strings.Trim(imp.Path.Value, `"`)
				for _, rule := range banned {
					if path == rule || (strings.HasSuffix(rule, "/") && strings.HasPrefix(path, rule)) {
						t.Errorf("%s imports forbidden package %q", rel, path)
					}
				}
			}
		}
	})
}

func TestNoEnvReadsOutsideConfig(t *testing.T) {
	walkGoFiles(t, repoRoot(t), false, func(rel string, fset *token.FileSet, file *ast.File) {
		if strings.HasPrefix(rel, "internal/config/") {
			return
		}
		ast.Inspect(file, func(n ast.Node) bool {
			call, ok := n.(*ast.CallExpr)
			if !ok {
				return true
			}
			sel, ok := call.Fun.(*ast.SelectorExpr)
			if !ok {
				return true
			}
			pkg, ok := sel.X.(*ast.Ident)
			if !ok || pkg.Name != "os" {
				return true
			}
			switch sel.Sel.Name {
			case "Getenv", "LookupEnv", "Setenv", "Unsetenv":
				pos := fset.Position(call.Pos())
				t.Errorf("%s:%d calls os.%s outside internal/config", rel, pos.Line, sel.Sel.Name)
			}
			return true
		})
	})
}

func TestNoUnselectedStructUpdates(t *testing.T) {
	walkGoFiles(t, repoRoot(t), false, func(rel string, fset *token.FileSet, file *ast.File) {
		for _, decl := range file.Decls {
			fn, ok := decl.(*ast.FuncDecl)
			if !ok || fn.Body == nil {
				continue
			}
			mapVars := collectMapVars(fn)
			ast.Inspect(fn.Body, func(n ast.Node) bool {
				call, ok := n.(*ast.CallExpr)
				if !ok || len(call.Args) != 1 {
					return true
				}
				sel, ok := call.Fun.(*ast.SelectorExpr)
				if !ok || sel.Sel.Name != "Updates" {
					return true
				}
				if hasChainMethod(sel.X, "Select") || hasChainMethod(sel.X, "Omit") {
					return true
				}
				if isMapExpr(call.Args[0], mapVars) {
					return true
				}
				pos := fset.Position(call.Pos())
				t.Errorf("%s:%d calls Updates(...) without a map[string]any or Select(...); GORM silently skips zero values like enabled=false or sort=0", rel, pos.Line)
				return true
			})
		}
	})
}

func collectMapVars(fn *ast.FuncDecl) map[string]bool {
	vars := map[string]bool{}
	if fn.Type != nil && fn.Type.Params != nil {
		for _, field := range fn.Type.Params.List {
			if _, isMap := field.Type.(*ast.MapType); isMap {
				for _, name := range field.Names {
					vars[name.Name] = true
				}
			}
		}
	}
	ast.Inspect(fn.Body, func(n ast.Node) bool {
		switch stmt := n.(type) {
		case *ast.AssignStmt:
			for i, lhs := range stmt.Lhs {
				ident, ok := lhs.(*ast.Ident)
				if !ok || i >= len(stmt.Rhs) {
					continue
				}
				if isMapExpr(stmt.Rhs[i], vars) {
					vars[ident.Name] = true
				}
			}
		case *ast.ValueSpec:
			_, isMapType := stmt.Type.(*ast.MapType)
			for i, name := range stmt.Names {
				if isMapType || (i < len(stmt.Values) && isMapExpr(stmt.Values[i], vars)) {
					vars[name.Name] = true
				}
			}
		}
		return true
	})
	return vars
}

func isMapExpr(expr ast.Expr, mapVars map[string]bool) bool {
	switch e := expr.(type) {
	case *ast.CompositeLit:
		_, ok := e.Type.(*ast.MapType)
		return ok
	case *ast.CallExpr:
		if ident, ok := e.Fun.(*ast.Ident); ok && ident.Name == "make" && len(e.Args) >= 1 {
			_, ok := e.Args[0].(*ast.MapType)
			return ok
		}
	case *ast.Ident:
		return mapVars[e.Name]
	}
	return false
}

func hasChainMethod(expr ast.Expr, method string) bool {
	for expr != nil {
		call, ok := expr.(*ast.CallExpr)
		if !ok {
			return false
		}
		sel, ok := call.Fun.(*ast.SelectorExpr)
		if !ok {
			return false
		}
		if sel.Sel.Name == method {
			return true
		}
		expr = sel.X
	}
	return false
}

func TestNoPanicOutsideInit(t *testing.T) {
	walkGoFiles(t, repoRoot(t), false, func(rel string, fset *token.FileSet, file *ast.File) {
		for _, decl := range file.Decls {
			fn, ok := decl.(*ast.FuncDecl)
			if !ok || fn.Body == nil {
				continue
			}
			if fn.Recv == nil && (fn.Name.Name == "init" || strings.HasPrefix(fn.Name.Name, "must")) {
				continue
			}
			ast.Inspect(fn.Body, func(n ast.Node) bool {
				call, ok := n.(*ast.CallExpr)
				if !ok {
					return true
				}
				if ident, ok := call.Fun.(*ast.Ident); ok && ident.Name == "panic" {
					pos := fset.Position(call.Pos())
					t.Errorf("%s:%d calls panic(...) outside init/must*(); return sentinel errors instead", rel, pos.Line)
				}
				return true
			})
		}
	})
}

func TestNoHandlerErrorStringComparison(t *testing.T) {
	walkGoFiles(t, repoRoot(t), false, func(rel string, fset *token.FileSet, file *ast.File) {
		if !strings.HasPrefix(rel, "internal/handler/") {
			return
		}
		ast.Inspect(file, func(n ast.Node) bool {
			bin, ok := n.(*ast.BinaryExpr)
			if ok && (bin.Op == token.EQL || bin.Op == token.NEQ) {
				if hasErrErrorCall(bin.X) || hasErrErrorCall(bin.Y) {
					pos := fset.Position(bin.Pos())
					t.Errorf("%s:%d compares err.Error(); use errors.Is with sentinel errors", rel, pos.Line)
				}
			}
			return true
		})
	})
}

func hasErrErrorCall(expr ast.Expr) bool {
	call, ok := expr.(*ast.CallExpr)
	if !ok || len(call.Args) != 0 {
		return false
	}
	sel, ok := call.Fun.(*ast.SelectorExpr)
	return ok && sel.Sel.Name == "Error"
}

func TestRouterMountsInBothModes(t *testing.T) {
	for _, env := range []string{"development", "production"} {
		t.Run(env, func(t *testing.T) {
			cfg := &config.Config{
				Env:          env,
				DatabasePath: ":memory:",
				JWTSecret:    "test-secret-key-for-router-smoke",
				CORSOrigins:  []string{"http://localhost:4317"},
			}
			db, err := database.Open(cfg)
			if err != nil {
				t.Fatal(err)
			}
			sqlDB, err := db.DB()
			if err != nil {
				t.Fatal(err)
			}
			t.Cleanup(func() { _ = sqlDB.Close() })
			if err := database.Migrate(db); err != nil {
				t.Fatal(err)
			}
			if engine := router.New(cfg, db); engine == nil {
				t.Fatal("router.New returned nil")
			}
		})
	}
}
