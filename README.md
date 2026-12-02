# Relay — local torrent transfers

Requires Node.js 22 or newer. From this folder:

```sh
npm ci --omit=optional
npm start
```

Open http://127.0.0.1:4317 in your browser. Upload a `.torrent` file (up to 6 MB) or paste a BitTorrent v1 magnet link. Wait for metadata, select files, then click **Download selected**. Supports all file types, including videos.

Files are saved in `downloads/`, under a separate name-and-hash directory for each torrent. To choose another destination, start with `DOWNLOAD_DIR="/absolute/path" npm start`. Set `PORT=4320` if needed.

Pause/resume and remove are available for each transfer. Removing keeps downloaded files. Downloading also uploads verified pieces to other peers; completed transfers seed until paused, removed, or the server stops. Keep the terminal running. Press Ctrl+C to stop.

The queue is held in memory. After restarting, add the same torrent and select its files again: existing pieces are verified and reused. Magnet metadata requires available peers; a torrent with no seeders may stall. This is a local app, not a hosted download service. It supports BitTorrent v1/hybrid torrents; v2-only torrents are not supported by the engine.

Built on WebTorrent: https://github.com/webtorrent/webtorrent/blob/master/docs/api.md

Dependency note: npm audit reports an upstream `ip` advisory through bittorrent-tracker (including in the latest WebTorrent release). The affected helper is in tracker-server code; this app runs a tracker client, not a tracker server. Optional native uTP is omitted; a startup warning is expected and TCP transfers still work.
