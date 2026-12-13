# Hebraico passo a passo (ivritapp)

Aplicativo para aprender hebraico em português: jornada de lições, alfabeto e vogais, revisão espaçada, exercícios, diálogos, plano de estudo e áudio. Funciona como app instalável (PWA) e abre offline depois da primeira visita.

O servidor é em **Python (Flask)**. A interface roda no navegador, em HTML, CSS e JavaScript dentro de `static/`. O progresso do estudante fica salvo no próprio aparelho.

## Rodar no computador

```bash
python -m venv .venv
source .venv/bin/activate        # no Windows: .venv\Scripts\activate
pip install -r requirements.txt
python app.py                    # abre em http://localhost:8000
```

## Testes

```bash
pytest
```

Os testes conferem que a página abre, que todos os arquivos usados existem, que o manifesto e os ícones estão corretos e que o service worker é servido na raiz.

## Publicar

- **Cloudflare (Workers):** o `wrangler.jsonc` já aponta a pasta `static/`. Basta conectar o repositório; o comando de deploy padrão é `npx wrangler deploy`. Não precisa do Flask, porque o app é só arquivos estáticos.
- **Com gunicorn** (Render, Railway, Heroku, etc.): o `Procfile` já está pronto.
- **Com Docker:** `docker build -t ivritapp . && docker run -p 8000:8000 ivritapp`
- O site precisa estar em **HTTPS** para o navegador oferecer "Instalar app" e para o modo offline funcionar.

## Estrutura

```
app.py                   servidor Flask (página, manifesto, service worker, /healthz)
static/index.html        página do aplicativo (esta pasta é a que vai para a hospedagem)
static/css/app.css       estilos (tema marrom, dourado e branco)
static/js/app1.js        lógica principal do app
static/js/app2-5.js      efeitos, áudio e instalação
static/js/pwa.js         registra o service worker
static/sw.js             cache offline
static/manifest.webmanifest, static/icons/   dados e ícones do app instalável
tests/                   testes automáticos
```

## Áudio

O áudio usa a voz em hebraico do próprio aparelho (Web Speech API). Se o aparelho não tiver a voz instalada, ela pode ser adicionada nas configurações de voz do sistema.
