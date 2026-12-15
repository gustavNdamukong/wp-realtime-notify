const http = require('http');
const { WebSocketServer, WebSocket } = require('ws');

const SECRET = process.env.NOTIFY_SECRET || '';

// 1. An ordinary web server: WordPress POSTs news to /notify
const server = http.createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/notify') {
        if (!SECRET || req.headers['x-notify-secret'] !== SECRET) {
            res.statusCode = 403;
            res.end('Forbidden\n');
            return;
        }

        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            for (const client of wss.clients) {
                if (client.readyState === WebSocket.OPEN) {
                    client.send(body);
                }
            }
            res.end('Sent to ' + wss.clients.size + ' browser(s)\n');
        });
        return;
    }

    res.statusCode = 404;
    res.end();
});

// 2. A WebSocket server on the same port: browsers connect and stay connected
const wss = new WebSocketServer({ server });

wss.on('connection', socket => {
    console.log('A browser connected');
    socket.send(JSON.stringify({ message: 'Welcome! You will hear about new posts here.' }));
});

server.listen(8080, () => console.log('Listening on http://localhost:8080 and ws://localhost:8080'));