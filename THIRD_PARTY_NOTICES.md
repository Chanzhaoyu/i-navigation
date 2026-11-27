# Third-party notices

## FFmpeg

Binary release packages produced by `scripts/package.sh` include FFmpeg from
[BtbN/FFmpeg-Builds](https://github.com/BtbN/FFmpeg-Builds) unless `FFMPEG_BIN`
is supplied.

The default release is `autobuild-2026-11-25-12-41` / `N-129288-gc81e35cf2b`
and the default `gpl` build is used because the MP4/H.264 path requires
GPL-covered components such as x264. `package.sh` verifies the downloaded
archive against the release's `checksums.sha256`. The Linux binary is linked
against the host glibc, so Alpine/musl deployments should supply a compatible
custom binary. FFmpeg licensing and source information:

- FFmpeg project: https://ffmpeg.org/
- FFmpeg source: https://ffmpeg.org/download.html#get-sources
- FFmpeg license: https://ffmpeg.org/legal.html
- Windows, Linux and build scripts: https://github.com/BtbN/FFmpeg-Builds
- Bundled release: https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/tag/autobuild-2026-11-25-12-41

The exact source link and FFmpeg configuration are available in the build logs
published with the corresponding FFmpeg-Builds release. If you redistribute a
package, keep this notice with the FFmpeg binary and satisfy the applicable
GPL source-offer requirements.
