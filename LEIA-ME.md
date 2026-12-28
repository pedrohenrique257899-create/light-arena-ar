# LIGHT ARENA AR — guia sem programação

## O que você precisa
- Um computador, para publicar o jogo (só uma vez).
- Contas gratuitas em github.com e render.com.
- Celulares para jogar. Realidade aumentada: **Android com Google Chrome** e com o app
  "Google Play Services para RA" (ARCore). **iPhone não faz AR no navegador**: use o modo "Câmera + sensores".

## Publicar na internet (necessário para usar a câmera no celular)
1. Extraia o arquivo ZIP. Vai aparecer a pasta `light-arena-ar`.
2. Entre em https://github.com, crie uma conta e clique em **New repository**. Nome: `light-arena-ar`. Clique em **Create repository**.
3. Na página seguinte, clique em **uploading an existing file**.
4. Abra a pasta `light-arena-ar`, selecione **tudo o que está dentro dela** e arraste para a página.
   As pastas `server`, `shared`, `public` e `test` precisam aparecer na lista. Clique em **Commit changes**.
5. Entre em https://render.com e crie a conta usando o botão do GitHub.
6. Clique em **New** > **Web Service** e escolha o repositório `light-arena-ar`.
7. Confira: Runtime **Node**; Build Command `npm install`; Start Command `npm start`; plano **Free**.
8. Clique em **Deploy** e espere aparecer "Live". Copie o endereço (algo como `https://light-arena-ar.onrender.com`).
9. Abra esse endereço nos dois celulares.

Os nomes dos botões desses sites podem mudar um pouco com o tempo.
No plano gratuito o servidor "dorme" após 15 minutos sem uso e leva cerca de 1 minuto para acordar.
Quando ele reinicia, as salas abertas são apagadas.

## Instalar no Android como APK
Faça primeiro a publicação acima: o APK é uma "casca" que abre o seu jogo publicado, e precisa de internet.
1. No computador, abra https://www.pwabuilder.com e cole o endereço do seu jogo.
2. Escolha **Package for stores** > **Android** e baixe o pacote.
3. Envie o arquivo `.apk` do pacote para o celular, toque nele e permita "instalar apps desconhecidos".
4. Para o app abrir sem a barra de endereço, pegue o arquivo `assetlinks.json` que vem no pacote. No GitHub, clique em
   **Add file** > **Create new file**, dê o nome `public/.well-known/assetlinks.json`, cole o conteúdo e salve.
5. Guarde a chave de assinatura que vem no pacote; ela é necessária para atualizar o app.

Sem APK: no Chrome do celular, abra o jogo e use o menu (três pontos) > **Adicionar à tela inicial**.

## Testar no seu computador (opcional)
1. Instale o **Node.js LTS** em https://nodejs.org.
2. Windows: dê dois cliques em `INICIAR-NO-WINDOWS.bat`. Mac/Linux: no terminal, dentro da pasta, `npm install` e depois `npm start`.
3. Abra http://localhost:3000. Para testar o X1 sozinho, abra duas janelas lado a lado.

Abrir o `index.html` com dois cliques **não funciona**: o jogo precisa do servidor.

## Como jogar um X1
1. Jogador 1: **CRIAR SALA** e envie o código. Jogador 2: **ENTRAR NA SALA**.
2. Jogador 1: **INICIAR PARTIDA**.
3. Cada um escolhe o modo e toca em **ENTRAR NA ARENA**.
4. A contagem começa quando os dois estiverem prontos. Quem zerar os 200 de vida do outro vence.

### Calibração em realidade aumentada (os dois no mesmo lugar)
Coloque duas marcas no chão (folhas de papel, por exemplo), a **3 metros** uma da outra: **A** e **B**.
Os **dois jogadores** marcam primeiro A e depois B, mirando exatamente nas mesmas folhas.
Assim a arena virtual fica no mesmo lugar para os dois, e o alvo de cada um é a posição do celular do outro.
Se os objetos saírem do lugar, abra o menu (☰) > **Centralizar / recalibrar**.

Se vocês estiverem longe um do outro, usem os modos **Câmera** ou **Demonstração**, em que o adversário aparece como uma placa-alvo.

### Controles
| | Celular | Computador |
|---|---|---|
| Mirar | girar o celular (ou arrastar na Demonstração) | mouse (clique na tela para travar; Esc solta) |
| Andar | controle redondo (na AR, andar de verdade) | W A S D |
| Atirar | botão FOGO | clique ou barra de espaço |
| Recarregar | RECARREGAR | R |
| Trocar arma | botões à direita | 1, 2, 3, 4 |

## Segurança
Jogue em local amplo e sem obstáculos, longe de escadas e ruas. A imagem da câmera fica **só no seu aparelho**:
não é enviada ao servidor, gravada nem usada para reconhecer pessoas. O servidor recebe apenas posição, mira e ações do jogo.

## Limites que você precisa conhecer
- O servidor decide vida, dano, munição, cadência e resultado. Mas a **posição e a mira** vêm do celular;
  alguém com conhecimento técnico poderia falsificá-las. O jogo é pensado para partidas entre amigos.
- A precisão da AR depende da calibração e do aparelho (luz boa e chão com textura ajudam).
- Paredes e móveis reais não bloqueiam tiros; só as caixas e os barris virtuais.
- Armas e cenário são modelos 3D feitos por código: têm formato reconhecível, mas não são fotorrealistas.
- Não há banco de dados, contas, ranking nem chat.
- Se um jogador cair, o outro espera 20 segundos; depois vence. Fechar ou recarregar a página conta como queda.

## Pastas
    public/   telas, visual, câmera, AR, armas e sons
    server/   salas e regras oficiais
    shared/   dano das armas e cálculo de acertos (altere aqui para ajustar o equilíbrio)
    test/     testes automáticos das regras (npm test)

## Se der problema
| Sintoma | O que fazer |
|---|---|
| AR aparece desativada | Use Chrome no Android, instale/atualize "Google Play Services para RA". |
| Câmera não abre | O endereço precisa começar com https; libere a permissão no cadeado ao lado do endereço. |
| "O servidor não respondeu" | Aguarde 1 minuto (servidor acordando) e tente de novo. |
| Tela preta no modo Demonstração ou armas invisíveis | Atualize o navegador; se continuar, anote o modelo do aparelho e a mensagem na tela. |
