const WebSocket = require('ws');
const http = require('http');
const fs = require('fs');
const path = require('path');

// Porta dinâmica para o servidor online
const PORT = process.env.PORT || 3000;

const server = http.createServer((req, res) => {
    let urlPath = req.url.split('?')[0]; // Remove query strings da URL
    let filePath = '.' + (urlPath === '/' ? '/public/index.html' : '/public' + urlPath);
    const extname = String(path.extname(filePath)).toLowerCase();
    const mimeTypes = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
    const contentType = mimeTypes[extname] || 'application/octet-stream';

    fs.readFile(filePath, (error, content) => {
        if (error) {
            res.writeHead(404);
            res.end('Arquivo nao encontrado');
        } else {
            res.writeHead(200, { 'Content-Type': contentType });
            res.end(content, 'utf-8');
        }
    });
});

const wss = new WebSocket.Server({ server });
let salas = {};
const forcaCartas = { '4': 1, '5': 2, '6': 3, '7': 4, 'Q': 5, 'J': 6, 'K': 7, 'A': 8, '2': 9, '3': 10 };

wss.on('connection', (ws) => {
    ws.on('message', (message) => {
        const data = JSON.parse(message);
        const sala = salas[ws.sala];

        if (data.tipo === 'entrar') {
            const { sala: nomeSala, nick } = data;
            if (!salas[nomeSala]) {
                salas[nomeSala] = { jogadores: [], jogadas: [], rodadas: [], pontos: {}, valorMao: 1 };
            }
            ws.nick = nick;
            ws.sala = nomeSala;
            if (!salas[nomeSala].jogadores.find(j => j.nick === nick)) {
                salas[nomeSala].jogadores.push(ws);
                salas[nomeSala].pontos[nick] = 0;
            }
            if (salas[nomeSala].jogadores.length === 2) iniciarMao(nomeSala);
        }

        if (data.tipo === 'jogada' && sala) {
            sala.jogadas.push({ nick: ws.nick, carta: data.carta });
            sala.jogadores.forEach(j => {
                if (j.nick !== ws.nick) j.send(JSON.stringify({ tipo: 'oponente_jogou', carta: data.carta }));
            });
            if (sala.jogadas.length === 2) setTimeout(() => processarRodada(ws.sala), 800);
        }
    });
});

// Funções de gerarCarta, iniciarMao e processarRodada (mantidas do anterior)
function gerarCarta() {
    const v = ['4','5','6','7','Q','J','K','A','2','3'];
    const n = ['S','D','H','C'];
    return { valor: v[Math.floor(Math.random()*10)], naipe: n[Math.floor(Math.random()*4)] };
}

function iniciarMao(nomeSala) {
    const s = salas[nomeSala];
    const vira = gerarCarta();
    s.jogadas = []; s.rodadas = []; s.valorMao = 1;
    s.jogadores.forEach(j => {
        const mao = [gerarCarta(), gerarCarta(), gerarCarta()];
        j.send(JSON.stringify({ tipo: 'start', vira, mao }));
    });
}

function processarRodada(nomeSala) {
    const s = salas[nomeSala];
    const [j1, j2] = s.jogadas;
    const v1 = forcaCartas[j1.carta.valor];
    const v2 = forcaCartas[j2.carta.valor];
    let venceu = v1 > v2 ? j1.nick : (v2 > v1 ? j2.nick : 'empate');
    s.rodadas.push(venceu);
    s.jogadas = [];
    s.jogadores.forEach(j => {
        j.send(JSON.stringify({ tipo: 'fim_rodada', resultado: venceu === 'empate' ? 'empate' : (venceu === j.nick ? 'vitoria' : 'derrota') }));
    });
}

server.listen(PORT, () => console.log(`Rodando na porta ${PORT}`));