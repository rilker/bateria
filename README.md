# Jogos por Câmera

Jogos que você controla com as mãos na frente da webcam, usando o MediaPipe Hands. Tudo roda no navegador e a imagem da câmera não sai do aparelho.

- **Bateria por Câmera**: toque bateria com as mãos no ar (ou clique / teclado), com amostras reais de bateria acústica.
- **Pedra, Papel e Tesoura por Câmera**: mostre o gesto para a câmera e jogue contra o computador.

**Jogar online:** https://rilker.github.io/jogos-por-camera/

## Como jogar

Abra o `index.html` no navegador (Chrome ou Edge) e escolha o jogo. Precisa de internet para baixar o MediaPipe pela CDN e permissão para usar a câmera.

## Estrutura

```
index.html                    menu com os dois jogos
bateria/
  index.html                  página
  css/style.css               estilos
  js/app.js                   câmera, detecção das batidas e áudio (WebAudio)
  js/sons.js                  amostras de bateria em base64
pedra-papel-tesoura/
  index.html                  página
  css/style.css               estilos
  js/app.js                   câmera, reconhecimento do gesto e placar
```

## Créditos dos sons

Bumbo, caixa, chimbal e tons: kit acústico do Tone.js (github.com/Tonejs/audio). Pratos e chimbal aberto: Versilian Community Sample Library (VCSL), CC0 / domínio público.
