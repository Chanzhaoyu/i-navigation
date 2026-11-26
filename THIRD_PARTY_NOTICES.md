# Third-party notices

## FFmpeg

Binary release packages produced by `scripts/package.sh` include FFmpeg from
[BtbN/FFmpeg-Builds](https://github.com/BtbN/FFmpeg-Builds) unless `FFMPEG_BIN`
is supplied.

The default `gpl` build is used because the MP4/H.264 path requires GPL-covered
components such as x264. FFmpeg licensing and source information:

- FFmpeg project: https://ffmpeg.org/
- FFmpeg source: https://ffmpeg.org/download.html#get-sources
- FFmpeg license: https://ffmpeg.org/legal.html
- Windows, Linux and build scripts: https://github.com/BtbN/FFmpeg-Builds

The exact source link and FFmpeg configuration are available in the build logs
published with the corresponding FFmpeg-Builds release. If you redistribute a
package, keep this notice with the FFmpeg binary and satisfy the applicable
GPL source-offer requirements.
