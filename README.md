# 🎁 Amigo Secreto de Natal

Sorteador de Amigo Secreto natalino, pensado para pessoas idosas: letras grandes, uma ação por tela, alto contraste e animações festivas.

- **Frontend:** Angular 22 (standalone, zoneless, Signals) + Tailwind CSS v4
- **Backend:** Firebase plano Spark (gratuito): Firestore + Authentication + Hosting. Sem Cloud Functions e sem Storage.
- **Plano completo:** [PLANO_DE_ACAO.md](PLANO_DE_ACAO.md)

## Como usar (organizador)

1. Acesse `https://amigo-secreto-01.web.app/admin` e entre com o Google (`dev.aprodrigues@gmail.com`).
2. Em **Dados da festa**, preencha nome, data, local e valor sugerido.
3. Cadastre todo mundo (**inclusive você**) com nome, foto e lista de presentes.
4. Envie os convites pelo botão **Enviar no WhatsApp** (a mensagem já leva o link e o código de 4 dígitos).
5. Toque em **Iniciar sorteio**. Cada pessoa abre o próprio link e descobre quem tirou.
6. Se alguém entrar ou sair depois, o sorteio fica **pausado** e o painel mostra o botão **Refazer sorteio agora**.

> 🔒 O painel nunca mostra quem tirou quem, nem para você. Para ver o seu, use o seu próprio link de convite.

## Desenvolvimento

Pré-requisitos: Node 22+, Java 21+ (para o emulador) e Firebase CLI (`npm i -g firebase-tools`).

```bash
npm install
npm run emulators   # terminal 1: Firestore + Auth locais (UI em http://localhost:4000)
npm start           # terminal 2: http://localhost:4200, conectado ao EMULADOR
```

`ng serve` usa o emulador (projeto `demo-amigo-secreto`) e nunca toca nos dados reais. No login do emulador, clique em "Add new account" e use o e-mail do admin.

Para testar no celular pela rede local: `npm run start:lan` e abra `http://IP-DO-PC:4200`.

### Testes

```bash
npm test                # unitários (Sattolo com 10.000 sorteios, máquina de estados, WhatsApp, imagem)
npm run test:blindagem  # verificação estática: o painel nunca lê `draws`, sem console.*
npm run test:rules      # firestore.rules no emulador (31 cenários de segurança)
npm run test:all        # tudo
```

## Deploy (Firebase Hosting + regras)

```bash
firebase login          # com uma conta que tenha acesso ao projeto amigo-secreto-01
npm run deploy          # build de produção + hosting + firestore.rules + índices
```

Antes do primeiro deploy, confira no Console do Firebase:

- **Authentication → Método de login → Google:** ativado.
- **Authentication → Configurações → Domínios autorizados:** contém `amigo-secreto-01.web.app` e `amigo-secreto-01.firebaseapp.com` (já vêm por padrão).
- **Firestore:** banco criado em `southamerica-east1`.

### "Fazer login com o Google" (Google Identity Services + One Tap)

O login do admin usa o **Google Identity Services**: o botão oficial "Fazer login com o Google", o One Tap e o FedCM (a janela nativa do navegador). Ele substitui o antigo Google Sign-In for Websites (`gapi.auth2`), que foi descontinuado. O token do Google é entregue ao Firebase Auth (`signInWithCredential`), então as regras não mudam.

Para ativar:

1. No Console do Firebase: **Authentication → Método de login → Google → Ativar**, depois abra **Configuração do SDK da Web** e copie o **ID do cliente da Web**.
2. Cole o ID em `googleWebClientId`, em [src/environments/firebase-config.ts](src/environments/firebase-config.ts).
3. No Google Cloud Console, em **APIs e Serviços → Credenciais**, abra o cliente "Web client (auto created by Google Service)" e confira em **Origens JavaScript autorizadas**:
   - `https://amigo-secreto-01.web.app`
   - `https://amigo-secreto-01.firebaseapp.com`
4. Rode `npm run deploy`.

Com o campo vazio, ou se o script do Google não carregar, o app usa automaticamente o popup do Firebase. No emulador o popup é sempre usado, porque o emulador não aceita tokens reais do Google.

### Travar o admin por UID (opcional, mais rígido)

Depois do primeiro login, copie o seu UID em **Authentication → Usuários** e, em [firestore.rules](firestore.rules), troque o corpo de `isAdmin()` pela linha comentada que usa `request.auth.uid`. Depois rode `npm run deploy`.

## Arquitetura de dados e segurança

| Coleção | Conteúdo | Visitante (sem login) | Admin logado |
|---|---|---|---|
| `event/current` | status, rodada, dados da festa | lê | lê/escreve |
| `participants/{id}` | nome, foto (Base64 ~20–40 KB), presentes | lê/lista | escreve |
| `invites/{token}` | participante, código, rodada vista | `get` + marcar "já vi" | lista/cria/apaga |
| `codes/{1234}` | token | `get` | cria/apaga |
| `draws/{token}` | quem a pessoa tirou | `get` (só sem login) | **só grava, nunca lê** |

- O participante usa uma instância do Firebase **sem Auth**, e o painel usa outra **com Auth**. As regras exigem `request.auth == null` para ler `draws`, então o servidor recusa qualquer leitura feita pela sessão do admin.
- O sorteio usa o algoritmo de **Sattolo** (um único ciclo: ninguém tira a si mesmo e não existem pares A↔B), com `crypto.getRandomValues`, gravado com `writeBatch` atômico. Os pares nunca saem da função `commitNewRound`.
- **Limite honesto:** sem servidor, o sorteio é gerado no navegador do admin. A blindagem impede spoilers acidentais (tela, serviços, console e bugs), mas não um admin técnico que intercepte a própria rede de propósito.
