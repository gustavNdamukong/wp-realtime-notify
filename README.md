# WP Realtime Notify

A small WordPress plugin, with its own tiny **Node.js WebSocket server**, that **pushes a live message to every
open browser the moment a post is published**. Nobody has to reload the page.

It's a teaching example. It shows, as simply as possible, the shape of every real-time system, whether it's
built with Laravel Reverb, Pusher, Ably or Socket.IO.

## The big picture: why two programs?

Normally a web page works like **sending letters**. The browser sends a request ("give me this page"), the
server sends back an answer, and that's the end of it. If something new happens on the server afterwards, the
browser doesn't find out until it asks again, for example when you reload the page.

A **WebSocket** works like a **phone call**. The browser opens a connection to a server, and the line **stays
open**. Now the server can speak first, whenever it has news.

WordPress can't hold a phone line open. It's written in **PHP**, and PHP runs **once per request**: it builds the
page, sends it, and **stops**. A program that has stopped can't keep a connection open. So we add a second,
tiny program, written in **Node.js**, whose only job is to **stay running** and keep the browsers' lines open.

That gives us a team of three:

```
   1. WordPress (PHP)            2. Our Node.js server                 3. Every open browser
   notices a post was     ──▶    receives the news, and         ──▶    shows the news
   published, and tells          passes it on to every                 the moment it arrives
   the Node server               browser on the line
        (a normal one-off HTTP request)           (over the WebSocket lines that stay open)
```

WordPress never talks to the browsers directly. It only tells the Node server, and the Node server tells
everyone else.

## What's in the repository

| Path | What it is |
|---|---|
| `wp-realtime-notify.php` | **The WordPress plugin** (piece 1). It waits for a post to be published for the first time. When one is, it sends the Node server a message such as `{"message": "New post: Live test", "url": "…"}`, with a shared **secret** attached as proof that the message really comes from your WordPress. |
| `websocket-server/server.js` | **The Node.js server** (piece 2). It listens on **port 8080** and is **two servers in one**, because it has two kinds of visitors. **WordPress** visits with an ordinary one-off HTTP request, `POST /notify`, to deliver news. The server checks the secret, answers, and that conversation ends. **Browsers** visit to open a **WebSocket**, a connection that **stays open** (`ws://localhost:8080`). One program can serve both on the same port because every WebSocket **starts** as an ordinary HTTP request asking to be "upgraded" into a lasting connection. The server spots that request and keeps that line open, while treating every other request as normal HTTP. Each piece of news that arrives through `/notify` is passed on to every browser that's connected. |
| `websocket-server/package.json` | The Node project's description. It lists the one library the server needs, [`ws`](https://github.com/websockets/ws), which adds WebSocket abilities to Node. |
| `README.md`, `LICENSE`, `.gitignore` | This guide, the licence, and the list of files Git must leave out (downloaded libraries and secrets) |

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

Without a secret, anyone who could reach the Node server could send it fake news, and every browser would show
it. So we make **one** secret, and give **the same secret** to both WordPress and the Node server.

- WordPress attaches it to every message it sends.
- The Node server accepts a message only if its secret matches.

WordPress and Node are two separate programs that can't read each other's files. So **each keeps its own copy
of the same secret**:

- **WordPress's copy** goes in `wp-config.php`, the WordPress settings file that is never published.
- **The Node server's copy** goes in a file in our **home folder**. We've chosen to name that file
  `.realtime-notify-secret`. The dot at the start hides it from normal folder listings.

The secret never goes in the code: this code is public.

1. Make a random secret and save it straight into that file (macOS or Linux terminal):

   ```bash
   openssl rand -hex 32 > ~/.realtime-notify-secret
   ```

   `openssl rand -hex 32` makes 64 random characters. `>` saves them into the file instead of printing them,
   and `~` means your home folder.

   > Don't keep it inside `wp-content/`. Apache serves files from there to anyone who asks for them,
   > including a file whose name starts with a dot.

2. **Give WordPress its copy.** Show the secret with `cat ~/.realtime-notify-secret`, copy the 64 characters,
   and add this line to `wp-config.php`, above `/* That's all, stop editing! */`:

   ```php
   define( 'REALTIME_NOTIFY_SECRET', 'paste-your-64-characters-here' );
   ```

   Without it, the plugin does nothing.

3. **The Node server's copy** is already in `~/.realtime-notify-secret`. The server reads it each time you start
   it, as the next section shows. If the server is started without it, it refuses every message with **403**.

## Running it

You'll need **two terminal windows** and **one browser tab** open at the same time. Each step plays one of the
three pieces from the big picture, starting with the Node server, which everything else talks to.

### Step 1. Start the Node server (terminal window 1)

Go into the server's folder. Then, in **one** line, read the secret from its file into an **environment
variable** called `NOTIFY_SECRET`, and start the server:

```bash
cd wp-content/plugins/wp-realtime-notify/websocket-server
NOTIFY_SECRET=$(cat ~/.realtime-notify-secret) node server.js
```

- An **environment variable** is a named value handed to a program **as it starts**.
  - `$(cat ~/.realtime-notify-secret)` is replaced by the contents of the secret file.
  - `NOTIFY_SECRET=… node server.js` hands that value to the program under the name `NOTIFY_SECRET`.
- Inside `server.js`, the code reads it back with `process.env.NOTIFY_SECRET`. That's how the server learns the
  secret without it ever being written in the code.
- So two languages take part. The line above is **shell** code, and it **writes** the value. `process.env` is
  **Node.js** code, and it **reads** it. `process` is an object Node.js gives every program, with no
  `require()` needed. It describes the running program (a "process"), and `process.env` holds every
  environment variable the program was started with.

**You should see:** `Listening on http://localhost:8080 and ws://localhost:8080`, and then nothing more. The
server is now **waiting**, and it keeps running until you press **Ctrl + C**. Leave this window alone. (A
program reads its environment only once, when it starts. So if you ever change the secret, stop the server and
start it again.)

### Step 2. Connect a browser, to be a listener (browser tab)

Next we need someone to receive the news: a browser with a WebSocket line open to our server. On a real site,
this code would sit in a script on your pages. To keep things simple, we type it into the browser's console.

Open any page of your site (e.g. `http://localhost/your-site/`), then open the console (**Cmd + Option + J** on
a Mac, **Ctrl + Shift + J** on Windows). Run these two lines, one at a time:

```js
const ws = new WebSocket('ws://localhost:8080');
ws.onmessage = e => console.log('Got:', e.data);
```

- **Line 1** opens the "phone line" to our Node server. `new WebSocket()` is built into every browser, and
  `ws://` is the WebSocket version of `http://`. The line stays open until the tab is closed or reloaded.
- **Line 2** says what to do **each time** the server sends something down the line: print `Got:` followed by
  the message. `e` is the message event, and `e.data` is the message's text.

**You should see:**
- In the browser console: `Got: {"message":"Welcome! You will hear about new posts here."}`. The server greets
  every browser that connects.
- In terminal window 1: `A browser connected`.

**If you reload the page,** the line is closed. Run the two lines again.

### Step 3. Test the server by pretending to be WordPress (terminal window 2)

Before involving WordPress, we check the Node server on its own. If something goes wrong later, we'll then
know the server isn't the problem.

`curl` is a terminal program that sends web requests, so it can do exactly what WordPress will do: send news
to `/notify`, with the secret attached. Open a **second** terminal window (the first is busy running the
server), and run:

```bash
S=$(cat ~/.realtime-notify-secret)
curl -i -H "X-Notify-Secret: $S" -d '{"message":"Hello"}' http://localhost:8080/notify
```

- **Line 1** keeps the secret in a short shell variable, `S`, so the second line stays readable.
- **Line 2** sends a `POST` request to the server's `/notify` address:
  - `-H` attaches the secret as a header called `X-Notify-Secret`, exactly as WordPress will.
  - `-d` sends the news itself, `{"message":"Hello"}`.
  - `-i` shows the server's full answer, status line included.

**What should happen, and why:**

| Where | You should see | Why |
|---|---|---|
| Terminal window 2 | `HTTP/1.1 200 OK` and `Sent to 1 browser(s)` | The secret matched, so the server accepted the news and passed it to the 1 connected browser |
| Browser console | `Got: {"message":"Hello"}`, instantly, without reloading | The server pushed it down the open WebSocket line from Step 2 |

**Now check that the lock works.** Run the same command **without** the secret header:

```bash
curl -i -d '{"message":"fake news"}' http://localhost:8080/notify
```

You should get `HTTP/1.1 403 Forbidden`, and **nothing** appears in the browser console. Strangers can't send
news.

### Step 4. The real thing: publish a post in WordPress

Keep the server running and the console tab open. In a **second** browser tab, go to **Posts → Add New Post**.
Give it a title, for example **`Live test`**, and click **Publish** (then **Publish** again in the panel that
slides out). Now switch back to the first tab.

**You should see** the news in the console straight away, with no reload. It's built from **the post you just
published**: its exact title, and its address on your site.

```
Got: {"message":"New post: Live test","url":"http:\/\/localhost\/your-site\/2026\/12\/15\/live-test\/"}
```

- `"message"` is `New post: ` followed by your post's **exact title**. A post called `My holiday photos` would
  show `New post: My holiday photos`.
- `"url"` is the full address of that new post.
- **Why `\/` instead of `/`?** WordPress's JSON writer turns every `/` into `\/` by default, an old safety
  habit. In JSON both mean the same character, and any program that reads the message
  (`JSON.parse(e.data).url`) gets an ordinary address back.

## How it works: following one post from "Publish" to the console

Here is what happens behind the scenes in Step 4, in order, with the code that does each part.

**1. WordPress announces that a status changed.** When you click **Publish**, the post's status changes from
`draft` to `publish`. WordPress then fires a **hook**, a named moment that plugins can listen for, called
`transition_post_status`. Our plugin signs up for it each time WordPress loads the plugin:

```php
add_action('transition_post_status', [$this, 'onStatusChange'], 10, 3);
```

This means: "when `transition_post_status` happens, run our `onStatusChange` method, with the default
priority (`10`), and pass it all `3` values the hook offers". Those values are the new status, the old status,
and the post.

**2. The plugin checks it's a brand-new post, and builds the message.**

```php
function onStatusChange($newStatus, $oldStatus, $post)
{
    if ($newStatus !== 'publish' || $oldStatus === 'publish') return;
    if ($post->post_type !== 'post') return;
    if (!defined('REALTIME_NOTIFY_SECRET')) return;

    $message = [
        'message' => 'New post: ' . get_the_title($post),
        'url' => get_permalink($post)
    ];
```

The three `return` lines stop early unless all three are true:
- the post is being published **now**. Editing an already-published post also fires the hook, as
  `publish` → `publish`, and we don't want to announce it twice.
- it's a normal post, not a page.
- the secret has been set in `wp-config.php`.

Then `get_the_title($post)` and `get_permalink($post)` fetch **your** post's title and address. This is where
`Live test` comes from.

**3. WordPress sends the news to the Node server**, with the secret attached:

```php
    wp_remote_post('http://localhost:8080/notify', [
        'headers' => [
            'Content-Type' => 'application/json',
            'X-Notify-Secret' => REALTIME_NOTIFY_SECRET
        ],
        'body' => wp_json_encode($message),
        'timeout' => 3
    ]);
}
```

- `wp_remote_post()` is WordPress's way of sending a web request from PHP. It's the same request `curl` sent
  in Step 3. (In the plugin, the address is kept in the property `$this->serverUrl`; it's written out here to
  make it clear.)
- `wp_json_encode()` turns the PHP array into JSON text.
- `'timeout' => 3` means that if the Node server isn't running, WordPress gives up after 3 seconds and
  publishes the post anyway. A missing live message must never stop you from publishing.

**4. The Node server checks the secret.** It reads its own copy from the environment variable (Step 1) and
compares it with the header WordPress sent:

```js
const SECRET = process.env.NOTIFY_SECRET || '';
// ...
if (!SECRET || req.headers['x-notify-secret'] !== SECRET) {
    res.statusCode = 403;
    res.end('Forbidden\n');
    return;
}
```

If the server has no secret, or the header doesn't match, it answers **403 Forbidden** and stops: nothing is
sent to anyone. (Node gives header names in lower case, hence `x-notify-secret`.)

**5. The Node server passes the news on to every connected browser:**

```js
for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
        client.send(body);
    }
}
res.end('Sent to ' + wss.clients.size + ' browser(s)\n');
```

- `wss.clients` is the list of every browser line that's open, including yours from Step 2. `wss` is the
  WebSocket server, created further down in `server.js` with `const wss = new WebSocketServer({ server })`.
- Using `wss` above the line that creates it is safe. This code is **inside a function**, and a function only
  runs when it is **called**. Node calls it when a request arrives, and requests can only arrive after
  `server.listen(8080)`, the **last** line of the file. By then, `wss` exists.
- Each one that is still open gets the message, **exactly as WordPress sent it**.
- WordPress then gets a short answer, `Sent to 1 browser(s)`, and its request is over.

**6. Your browser receives it and runs the function from Step 2:**

```js
ws.onmessage = e => console.log('Got:', e.data);
```

…which prints `Got: {"message":"New post: Live test", …}` in the console. **The whole journey takes a fraction of
a second.**

## Checking everything works

Each check below matches a step above. If one fails, the "where to look" column tells you which piece to
inspect.

| Test | Expected | If not, where to look |
|---|---|---|
| Step 3: `curl` with the right secret | `200 OK`, `Sent to N browser(s)`; each connected console prints the message | `403`: the server was started without the secret (restart it as in Step 1). `Connection refused`: the server isn't running. |
| Step 3: `curl` without the secret, or with a wrong one | `403 Forbidden`; nothing is sent | If it says `200`, the lock isn't working: check `server.js` |
| Step 4: publishing a new post | Each connected console prints `New post: <your title>` | Is the plugin active? Is `REALTIME_NOTIFY_SECRET` in `wp-config.php`, and is it the same as the file's? Did the page get reloaded (repeat Step 2)? |
| Updating a post that was already published | Nothing is sent | That's correct: only first-time publishing is announced |
| The Node server is stopped while you publish | WordPress waits up to 3 seconds, then publishes normally | That's correct: the post is never blocked |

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
