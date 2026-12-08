# Plano de Ação: Amigo Secreto Natalino

## 0. Três avisos antes de começar

1. **O limite da proteção contra spoilers.** Sem Cloud Functions, quem gera o sorteio é o navegador do admin. A proteção abaixo impede o spoiler **acidental**: tela, serviços, console, Angular DevTools e até um bug no código. Ela não impede um admin com conhecimento técnico que queira trapacear de propósito, interceptando a rede no momento do sorteio. Para uma família, isso costuma bastar.
2. **`@angular/animations` está obsoleto** nas versões recentes do Angular. Proponho usar o recurso nativo `animate.enter`/`animate.leave` com animações CSS e a View Transitions API (`withViewTransitions()`) nas trocas de tela. O resultado visual é o mesmo, com um app mais leve e sem depender de uma API que vai ser removida.
3. **AngularFire × SDK direto.** Recomendo usar o SDK modular do Firebase direto, dentro de services próprios que convertem `onSnapshot` em Signals. O AngularFire costuma atrasar em relação às versões novas do Angular, e isso traria risco de incompatibilidade sem ganho real.

---

## 1. Arquitetura Angular

**Stack:** a versão estável mais recente do Angular (confirmo na Fase 1), zoneless, standalone, Signals, TypeScript `strict`, Tailwind v4 (configuração via `@theme` no CSS), Vitest para os testes e o SDK modular do Firebase.

### Estrutura de pastas
```
src/app/
├── core/
│   ├── firebase/        # duas instâncias: "participante" (sem Auth) e "admin" (com Auth)
│   ├── models/          # Event, Participant, Invite, Draw (tipos estritos)
│   ├── data/            # helper docSignal()/querySignal(): onSnapshot → Signal, com limpeza via DestroyRef
│   └── utils/           # derangement.ts, token.ts, image-compress.ts, whatsapp.ts
├── shared/ui/           # big-button, confirm-dialog, avatar (foto ou iniciais), snow-background,
│                        # garland-header, page-shell, toast, icon-label
├── features/participant/
│   ├── home-code/       # campo de 4 dígitos
│   ├── invite-page/     # orquestra os estados (máquina de estados)
│   ├── identity-confirm/  waiting/  gift-reveal/  result/  redraw-alert/
│   └── invite.store.ts  # fachada com Signals do fluxo do participante
└── features/admin/      # carregado sob demanda (lazy), com guard
    ├── login/  dashboard/  participant-form/  photo-picker/
    ├── gift-list-editor/  draw-controls/  redraw-modal/  invite-share/
    └── services/        # admin-participants.service, draw-engine.service, admin-auth.service
```

### Rotas
| Rota | Tela |
|---|---|
| `/` | Código de 4 dígitos. Se o aparelho já conhece a pessoa, mostra "Continuar como [Nome]" |
| `/convite/:token` | Todo o fluxo do participante, sem mudar a URL (resiste a recarregar a página) |
| `/admin/entrar` | Login |
| `/admin` | Painel: lista, progresso e controles do sorteio (com guard) |
| `/admin/participante/novo` · `/admin/participante/:id` | Cadastro e edição |
| `**` | Página "não encontrada" com botão para voltar ao início |

O código do admin e o Firebase Auth ficam num pacote separado, carregado só em `/admin`. O participante baixa apenas o Firestore, o que deixa o app mais leve no celular.

### Estado em tempo real
Cada service expõe Signals alimentados por `onSnapshot`. No participante, o `InviteStore` escuta 4 documentos (evento, convite, sorteio e perfil do amigo) e calcula a tela atual com um `computed`:

| Condição | Tela |
|---|---|
| Código ou token inválido | "Não encontramos" |
| Primeira vez neste aparelho | "Olá, [Nome]! É você?" |
| Evento em `preparando` ou `pausado` | Aguardando |
| `ativo` e `viewedRound == round` | Resultado (com "Esconder / Mostrar nome") |
| `ativo`, `viewedRound > 0` e `viewedRound < round` | **Alerta "O sorteio foi refeito!"**, depois Pronto |
| `ativo` e nunca abriu | Pronto: caixa de presente |
| (estado local passageiro) | Animação de revelação |

---

## 2. Firestore: modelagem e segurança

### Coleções
| Caminho | Conteúdo | Participante (sem login) | Admin logado |
|---|---|---|---|
| `event/current` | `status` (preparando/ativo/pausado), `round`, título, data da festa, valor sugerido | ler | ler e escrever |
| `participants/{pid}` | nome, foto (Base64), lista de presentes, data de criação | só `get` pelo id, sem listar | ler, listar e escrever |
| `invites/{token}` | `participantId`, `shortCode`, `viewedRound`, `viewedAt` | `get` e **update restrito** | ler, listar, criar e apagar |
| `codes/{1234}` | `token` | só `get` | escrever |
| `draws/{token}` | `receiverId`, `round` | só `get`, e **apenas sem login** | **só escrever, nunca ler** |

### Como cada exigência é atendida
- **O painel nunca vê os pares:** o painel lê só `participants`, `invites` e `event`, e nenhum desses guarda quem tirou quem. A regra de `draws` exige `request.auth == null`, então qualquer leitura feita pela sessão logada do admin é **recusada pelo servidor**, mesmo que venha de um bug no código. Por isso o fluxo do participante usa uma instância separada do Firebase, sem Auth: o admin abre o próprio link no mesmo navegador e vê o seu resultado normalmente.
- **Ninguém lista os pares:** `draws`, `invites` e `codes` só aceitam `get`. O token (cerca de 22 caracteres aleatórios gerados com `crypto.getRandomValues`) é ao mesmo tempo o ID do documento e a "chave" de acesso.
- **Registrar que já viu, sem login:** o participante só pode alterar `viewedRound` e `viewedAt` no próprio `invites/{token}`, e a regra exige que `viewedRound` seja igual ao `round` atual de `event/current` e que o evento esteja `ativo`. Nenhum outro campo pode ser alterado. Saber o token já é a prova de identidade.
- **Refazer sem precisar "resetar":** "já sorteou" significa `viewedRound == round`. Ao refazer, basta incrementar `round` e regravar todos os `draws` num único `writeBatch` atômico. Todo mundo volta automaticamente para "Ainda não abriu", e quem já tinha visto recebe o alerta.
- **Validação nas regras:** a foto é limitada a cerca de 200 KB na string, o nome tem tamanho máximo, a lista aceita até 20 presentes e os tipos são conferidos.
- **O link nunca muda:** o token é criado no cadastro e vale para todas as rodadas. A mensagem de WhatsApp enviada uma vez continua funcionando depois de um "refazer".

### Motor do sorteio
O algoritmo de Sattolo, com `crypto.getRandomValues`, gera **um único ciclo fechado**: ninguém tira a si mesmo e não existem pares A↔B (mínimo de 3 pessoas). Os pares existem só dentro de uma função pura e vão direto para o `writeBatch`. Eles nunca passam por signal, campo de service ou `console`. Uma regra de lint `no-console` ajuda a garantir isso, e o admin não usa cache persistente (IndexedDB).

**Teste:** 10 mil execuções para conferir que nenhuma pessoa tira a si mesma e que sempre sai um ciclo único.

### Remover participante
Um batch apaga, de uma vez, `participants`, `invites`, `codes` e `draws` daquela pessoa. A exclusão em `draws` não exige leitura, então funciona mesmo com a regra que bloqueia o admin.

### Testes de regras
Uso o **Firebase Emulator Suite**, que é local e gratuito, com `@firebase/rules-unit-testing`. Testo, por exemplo: "admin logado não consegue ler `draws`", "anônimo não consegue listar `draws`" e "participante não consegue mudar o próprio nome".

**Custos no plano Spark:** cerca de 6 leituras por participante a cada abertura, e um "refazer" com 30 pessoas gasta cerca de 31 gravações. Isso fica muito abaixo de 50 mil leituras e 20 mil gravações por dia.

---

## 3. Compressão de imagens
1. `<input type="file" accept="image/*">`: no celular aparece a opção "Câmera ou Galeria". O iPhone converte HEIC para JPEG sozinho.
2. `createImageBitmap(file, { imageOrientation: 'from-image' })` corrige fotos que saem deitadas por causa do EXIF.
3. **Recorte quadrado central** (lado = o menor entre largura e altura) e redução em duas etapas até 300×300, para não serrilhar.
4. `canvas.toDataURL('image/webp', q)`. Se o navegador devolver PNG (Safari antigo), uso JPEG como alternativa.
5. **Ajuste em laço:** começo com qualidade 0.82 e baixo de 0.1 em 0.1 até o arquivo ficar com até cerca de 40 KB (tamanho ≈ comprimento do Base64 × 0,75).
6. Pré-visualização imediata. Se a imagem não puder ser lida, mostro "Não conseguimos abrir essa foto. Tente outra."
7. **Orçamento:** cerca de 55 KB por documento, com folga enorme em relação ao limite de 1 MB. Quem não tiver foto aparece com as iniciais num círculo festivo.

---

## 4. UX para pessoas idosas e animações

### Base visual
- **Fundo:** creme `#FFF8EE`. Texto em marrom-escuro `#2B1D14`, com contraste em torno de 15:1.
- **Cores dos botões:** vermelho natal `#B3121F` e verde pinheiro `#1F5D3A`, sempre com texto branco (cerca de 7:1, nível AAA).
- **Dourado:** só decorativo, nunca como cor de texto.
- **Fontes:** Atkinson Hyperlegible no texto (feita para baixa visão), com corpo de 20px no celular. Uma fonte festiva fica restrita ao título/logo.
- **Botões:** largura total no celular, altura mínima de 56px, ícone sempre acompanhado de texto e contorno de foco grosso.
- **Interação:** uma ação principal por tela. Sem gestos de deslizar, sem toque longo e sem tempo limite.
- **Confirmações claras:** "Sim, remover" / "Não, voltar".
- **Mensagens de erro em linguagem calorosa.** `aria-live` anuncia as mudanças de status.
- **Prévia no WhatsApp:** tags Open Graph no `index.html`, para o link aparecer com imagem e título natalinos.

### Animações por tela
| Onde | Técnica | Por que é leve |
|---|---|---|
| Neve de fundo | Cerca de 25 flocos em CSS, animando só `transform` e `opacity` | Roda no compositor da GPU e não trava a rolagem |
| Pisca-pisca no cabeçalho | Lâmpadas com brilho pré-desenhado, piscando com `opacity` em sequência | Não redesenha a página |
| Troca de telas | View Transitions API, com `animate.enter/leave` nos elementos | Nativo, sem biblioteca |
| Caixa de presente | Ilustração em SVG e CSS 3D: pulsa parada; **um toque** faz chacoalhar (com vibração no Android) | Só CSS |
| Revelação | A tampa voa e gira, um clarão dourado aparece e o `canvas-confetti` solta confete vermelho, verde e dourado com estrelas; a foto entra com efeito de mola e o nome aparece grande. Cerca de 3 s, tudo automático depois do toque | `canvas-confetti` tem uns 6 KB |
| Alerta de refeito | Faixa dourada que balança e chama atenção, com botão grande | CSS |

Todas as animações respeitam a configuração `prefers-reduced-motion`. Também reduzo a quantidade de flocos em aparelhos fracos e pauso tudo quando a aba está escondida. Evito Lottie, que pesa uns 250 KB.

---

## 5. Roadmap por fases
Cada fase termina com algo que você consegue testar.

| Fase | Entregas | Como você valida |
|---|---|---|
| **1. Setup** | Projeto Angular (strict, zoneless), Tailwind v4, design tokens (cores e fontes), page shell com neve e pisca-pisca, `firebase init` (Hosting, Firestore, Emulators), as duas instâncias do Firebase | `ng serve` mostra a tela base festiva, inclusive no celular pela rede local |
| **2. Modelagem e Auth** | Models, helpers de Signal, `firestore.rules` completo, **testes de regras no emulador**, login do admin com guard | Os testes de regras passam e o login funciona só para o seu usuário |
| **3. CRUD do admin e fotos** | Lista, cadastro e edição de participantes, foto com compressão, editor da lista de presentes, remover com confirmação, gerar token e código, botões de copiar link e abrir WhatsApp | Você cadastra a família pelo celular e recebe a mensagem pronta no WhatsApp |
| **4. Motor do sorteio** | Sattolo com testes, "Iniciar Sorteio" (mínimo de 3 pessoas), modal de "Refazer" com a contagem de quem já viu, progresso em tempo real, estado "pausado" | Testes unitários passam, e você confere no console do navegador e no painel que nenhum par aparece |
| **5. Fluxo do participante** | Código de 4 dígitos, link mágico, "É você?", máquina de estados, caixa de presente, revelação, resultado com esconder/mostrar, alerta de refeito | Teste com dois aparelhos: refazer no admin faz o alerta aparecer na hora no outro celular |
| **6. Polimento e deploy** | Revisão de acessibilidade (contraste, foco, leitor de tela), teste em Android simples e iPhone, Lighthouse, Open Graph, `firebase deploy` | Link `*.web.app` no ar e Lighthouse com acessibilidade ≥ 95 |

---

## 6. Decisões em aberto

**Antes da Fase 1:**
1. **Projeto Firebase:** já existe? Se não, você cria no console (eu não consigo criar). A **região do Firestore não pode ser trocada depois**. Recomendo `southamerica-east1` (São Paulo).
2. **Login do admin:** Google Sign-In (recomendo) ou e-mail e senha? Nas regras, prefiro restringir pelo **UID**, que você me passa depois do primeiro login.

**Podem esperar até a fase indicada:**

3. **Código de 4 dígitos (Fase 3):** são só 10 mil combinações, e um script consegue testar todas em minutos. Recomendo **manter 4 dígitos e ativar o App Check com reCAPTCHA v3** (gratuito). As alternativas são passar para 6 dígitos ou aceitar o risco.
4. **Entrada ou saída de alguém com o sorteio ativo (Fase 4):** recomendo que o evento vá automaticamente para **"pausado"**: os participantes veem "estamos ajustando o sorteio" e o painel mostra a faixa "Refazer sorteio agora". A alternativa é remover e refazer num passo só.
5. **Ciclo único (Fase 4):** recomendo, porque elimina os pares A↔B. Ao refazer, **não dá para evitar que um par anterior se repita**, já que o admin não pode ler o sorteio antigo. Tudo bem?
6. **O participante editar a própria lista de presentes pelo link? (Fase 5)** Recomendo que sim. Exige uma regra extra, mas evita que você digite a lista de todo mundo.
7. **Lista de participantes na tela de espera ("Quem vai participar", com as fotos)? (Fase 5)** É festivo, mas expõe nomes e fotos para quem tiver qualquer link válido.
8. **Dados do evento (Fase 3):** nome (ex.: "Amigo Secreto da Família Santos"), data e local da festa e valor sugerido do presente. Além disso, você quer escrever a mensagem do WhatsApp ou prefere que eu proponha uma?
9. **Som (Fase 5):** um sininho na revelação, desligado por padrão com um botão "Ligar som"?
10. **Recorte da foto (Fase 3):** automático central (recomendo, por ser mais simples) ou com ajuste manual por arrastar e dar zoom?
11. **Escopo:** um evento por vez (recomendo) ou vários eventos e anos? E o endereço `*.web.app` padrão serve, ou haverá domínio próprio?

---

**Status:** aguardando aprovação. Para começar a Fase 1, só preciso das respostas aos itens 1 e 2.
