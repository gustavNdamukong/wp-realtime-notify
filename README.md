# WP Realtime Notify

A small WordPress plugin, with its own tiny **Node.js WebSocket server**, that **pushes a live message to every
open browser the moment a post is published**. Nobody has to reload the page.

It is a teaching example of the shape every real-time system has, whether it is built with Laravel Reverb,
Pusher, Ably or Socket.IO:

```
WordPress (PHP)  ──HTTP POST "a post was published"──▶  Node.js WebSocket server  ──push──▶  every open browser
 the publisher                                          the real-time server                   the browser clients
```

PHP runs once per request and then stops, so it can't hold connections open. That job goes to a small
long-running Node.js program. WordPress only tells it the news.

## What's in the repository

| Path | What it is |
|---|---|
| `wp-realtime-notify.php` | The WordPress plugin. When a post is published for the first time, it POSTs `{"message": "New post: …", "url": "…"}` to the Node server, with a shared secret in the `X-Notify-Secret` header. |
| `websocket-server/server.js` | The Node.js server, on port 8080. It is two servers in one: **HTTP** (`POST /notify`, which checks the secret) and **WebSocket** (`ws://…:8080`), which browsers connect to. Each accepted POST is sent to every connected browser. |
| `websocket-server/package.json` | Lists the one dependency, [`ws`](https://github.com/websockets/ws). |

## Requirements

- WordPress (any modern version) and PHP 7.4 or newer
- [Node.js](https://nodejs.org/) 18 or newer, on a machine that can keep a program running. Your own computer
  works for learning; in production that means a **VPS**. Ordinary shared hosting can't run long-running
  programs.

## Installation

1. Clone or download this repository into `wp-content/plugins/`, so you have
   `wp-content/plugins/wp-realtime-notify/wp-realtime-notify.php`.
2. Install the WebSocket library:

   ```bash
   cd wp-content/plugins/wp-realtime-notify/websocket-server
   npm install
   ```

   This creates `node_modules/`, which is not stored in this repository.
3. Create the shared secret (next section).
4. In the dashboard, go to **Plugins** and activate **WP Realtime Notify**.

## The shared secret

Without a secret, anyone could POST fake news to `/notify`, and every browser would show it. WordPress and
Node are two separate programs, so **each needs its own copy of the same secret**. It never goes in the code.

1. Make a random secret and store it in a file in your **home folder**, outside the website's folders:

   ```bash
   openssl rand -hex 32 > ~/.realtime-notify-secret
   ```

   > Don't keep it inside `wp-content/`. Apache serves files from there to anyone who asks for them,
   > including a file whose name starts with a dot.

2. **WordPress's copy:** add this line to `wp-config.php`, above `/* That's all, stop editing! */`, pasting the
   64 characters printed by `cat ~/.realtime-notify-secret`:

   ```php
   define( 'REALTIME_NOTIFY_SECRET', 'paste-your-64-characters-here' );
   ```

   Without it, the plugin does nothing.

3. **Node's copy:** pass it as the `NOTIFY_SECRET` environment variable when you start the server (next section).
   Without it, the server refuses every POST with **403**.

## Running it

Start the server and leave it running:

```bash
cd wp-content/plugins/wp-realtime-notify/websocket-server
NOTIFY_SECRET=$(cat ~/.realtime-notify-secret) node server.js
```

Connect a browser: open any page of your site, open the console (**Cmd + Option + J** on a Mac, **Ctrl + Shift +
J** on Windows), and run:

```js
const ws = new WebSocket('ws://localhost:8080');
ws.onmessage = e => console.log('Got:', e.data);
```

Test the server from a terminal:

```bash
S=$(cat ~/.realtime-notify-secret)
curl -i -H "X-Notify-Secret: $S" -d '{"message":"Hello"}' http://localhost:8080/notify
```

Then publish a new post in WordPress. The console shows the news straight away:

```
Got: {"message":"New post: Live test","url":"http:\/\/localhost\/…\/live-test\/"}
```

| Test | Expected |
|---|---|
| `curl` with the right secret | `200 OK`, `Sent to N browser(s)`; each connected console prints the message |
| `curl` without the secret, or with a wrong one | `403 Forbidden`; nothing is sent |
| Publishing a new post | Each connected console prints `New post: …` |
| Updating a post that was already published | Nothing is sent |
| The Node server is stopped | WordPress waits up to 3 seconds, then publishes normally |

## Good to know

- **The secret is compared on the server.** Only WordPress (on the server) ever sends it. It's never shown to
  browsers, which only *receive* messages.
- **For production:**
  - Run the Node server under a process manager such as `systemd` or `pm2`, so it restarts after crashes and
    reboots.
  - Serve it as `wss://` (secure WebSockets) behind a reverse proxy with HTTPS, such as Caddy or Nginx.
  - Keep `/notify` reachable only from WordPress's own server.
- **Ideas for improvement:**
  - Read the server's address from a `wp-config.php` constant, instead of the built-in
    `http://localhost:8080/notify`.
  - Add a small front-end script, so visitors see a notice on the page instead of in the console.
  - Use channels, so each browser receives only what concerns it.

## Licence

GPL-2.0-or-later, the same licence as WordPress. See [LICENSE](LICENSE).
