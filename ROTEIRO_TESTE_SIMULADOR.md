# 🧪 Roteiro de teste completo do simulador

Passo a passo para testar o Amigo Secreto de ponta a ponta no **simulador** (`/admin/simulador`) antes do sorteio real. Tempo estimado: 20 a 30 minutos.

> O simulador funciona só na memória da página. Recarregar a página apaga tudo, e nada é gravado no banco.

## 0. Preparação

- [ ] Rode o app: `npm run emulators` (terminal 1) e `npm start` (terminal 2), depois abra `http://localhost:4200/admin`.
  - O `npm start` usa o **emulador**, então nunca toca nos dados reais. No login do emulador, clique em "Add new account" e use o e-mail do organizador.
  - Para testar no site publicado, use `https://amigo-secreto-01.web.app/admin`. As regras do Firestore precisam estar publicadas, senão o painel não carrega.
- [ ] Entre no painel com a conta do organizador.
- [ ] Abra as ferramentas do navegador (F12) e deixe a aba **Console** à vista. Durante todo o teste, **não deve aparecer nenhum erro vermelho**.
- [ ] Anote o estado real antes de começar (você vai conferir no fim):
  - Status do evento (Preparando, Sorteio liberado ou Pausado): ______
  - Rodada atual: ______
  - Quantidade de participantes: ______
  - F12 → **Application → Local Storage**: anote as chaves que começam com `amigo-secreto:` e os valores delas.

## 1. Entrada e identificação visual

- [ ] No painel, o card **"Quer testar antes?"** aparece acima de "Participantes".
- [ ] Clique em **Simular sorteio**. A URL muda para `/admin/simulador`.
- [ ] A faixa amarela **"MODO SIMULAÇÃO — Nenhum dado real será alterado"** aparece no topo.
- [ ] Role a página: a faixa **fica fixa** no topo.
- [ ] Clique em **Sair do simulador**: você volta ao `/admin`. Entre de novo no simulador.
- [ ] Abra `/admin/simulador` numa aba anônima, sem login: você deve ser mandado para a tela de entrada.

## 2. Base da simulação

- [ ] A seção "1. Quem participa" indica **personagens fictícios (5 pessoas)**.
- [ ] A lista da seção 2 traz: Papai Noel, Mamãe Noel, Rena Rodolfo, Duende Bolota e Boneco de Neve Floquinho.
- [ ] Cada pessoa tem um **código simulado de 4 dígitos**, e os códigos são todos diferentes.
- [ ] O status mostra **Preparando** e "O sorteio simulado ainda não foi iniciado".
- [ ] Clique em **Copiar participantes atuais**. Se já houver gente cadastrada, a lista passa a ter os nomes, as fotos e os presentes reais, mas com **códigos novos** (diferentes dos reais).
  - Se não houver ninguém cadastrado, o botão fica desativado.
- [ ] Clique em **Usar personagens fictícios** para voltar à base de teste.

## 3. Fluxo do participante antes do sorteio

- [ ] Na seção 3, escolha **Papai Noel** e clique em **Abrir link simulado**. A página rola até o "celular simulado".
- [ ] Aparece **"Olá, Papai Noel! É você?"**.
- [ ] Clique em **Não sou eu**. Você volta para a tela do código, com o aviso "Tudo bem! Digite o seu código abaixo…".
- [ ] Digite um código que **não existe** (ex.: `0000`): aparece "Não encontramos esse código…".
- [ ] Digite o código simulado do Papai Noel (veja na lista). Ao completar o 4º número, ele entra sozinho.
- [ ] Clique em **Sim, sou eu!**. Aparece **"O sorteio vai começar em breve!"**, com a lista **"Quem vai participar (5)"** e as iniciais ou fotos.

## 4. Iniciar o sorteio simulado

- [ ] Na seção 2, clique em **Iniciar sorteio simulado**.
- [ ] O status muda para **Sorteio liberado**, a rodada é **1** e aparece "Já sortearam: 0 de 5".
- [ ] O cartão **"Simulação: Sorteio validado e salvo"** aparece, com:
  - [ ] a frase "Sorteio concluído sem erros! Todos os 5 participantes foram sorteados corretamente…";
  - [ ] os 5 itens do checklist marcados com ✓;
  - [ ] o horário e a "rodada 1";
  - [ ] **nenhum nome de quem tirou quem**.
- [ ] Clique em **Fechar status**: o cartão some.
- [ ] No "celular simulado" (que estava na espera), a tela muda **sozinha** para **"Chegou a hora, Papai!"** com a caixa de presente.

## 5. Abrir o presente e ver o resultado

- [ ] Clique em **Ligar som** e confira o sininho. Ligar e desligar o som aqui **não** muda a preferência real (confira no fim).
- [ ] Toque na caixa de presente (ou em "Abrir meu Amigo Secreto"). A sequência é: chacoalha → tampa voa → clarão → confetes.
- [ ] Em seguida aparece **"Seu Amigo Secreto"** já visível: foto ou iniciais, nome grande e **"Sugestões de presente"**.
- [ ] Clique em **Esconder nome**: o nome some e aparece "Toque para mostrar quem você tirou". Clique de novo para mostrar.
- [ ] No painel simulado, o contador passou para **"Já sortearam: 1 de 5"** e o chip da Papai Noel mostra **"Já sorteou"**.
- [ ] Quando alguém tirar o **Boneco de Neve Floquinho** (ele não tem presentes), a mensagem deve ser **"Ainda não há sugestões. Que tal uma surpresa feita com carinho?"**. Isso você confere no passo 6.
- [ ] Clique em **Ver como** na Papai Noel de novo: o resultado agora começa **escondido**, como acontece quando alguém volta mais tarde.

## 6. Todos os participantes

Repita o passo 5 para as outras 4 pessoas, usando **Ver como** na lista. Em cada uma:

- [ ] Aparece o "Olá, [Nome]! É você?" e você confirma.
- [ ] O amigo secreto **não é a própria pessoa**.
- [ ] Ao final, o contador mostra **"Já sortearam: 5 de 5"**.
- [ ] Anote quem cada um tirou (só aqui, na simulação!) e confirme que **todos foram tirados uma única vez** e que o grupo forma **uma única corrente** (ex.: A→B→C→D→E→A).
  - Se encontrar duas pessoas que tiraram uma à outra (A↔B), anote: isso é uma falha.

## 7. Pausar, entrar e sair

- [ ] Clique em **Pausar sorteio**. O status vira **Pausado**.
- [ ] No celular simulado (de qualquer pessoa já aberta), aparece **"Estamos ajustando o sorteio"**.
- [ ] Clique em **Adicionar participante fictício**: uma nova pessoa entra na lista (6 participantes). O status continua **Pausado**.
- [ ] Clique em **Refazer sorteio**. O cartão de status mostra "Refazer sorteio · rodada 2" com "6 participantes" e todos os itens ✓. O status volta a **Sorteio liberado**.
- [ ] Com o sorteio liberado, clique em **Adicionar participante fictício** de novo: o status vai sozinho para **Pausado**. Refaça o sorteio (rodada 3).
- [ ] Com o sorteio liberado, clique em **Remover** numa pessoa: o status vai para **Pausado**. O contador de participantes diminui.
- [ ] Se você estava "vendo como" a pessoa removida, o celular mostra **"Não encontramos esse convite"**, e o botão **Digitar meu código** leva à tela do código.
- [ ] Pessoa que **já tinha visto** um amigo que foi removido: ao refazer, ela não deve ver erro nenhum.

## 8. Alerta de "sorteio refeito"

- [ ] Garanta que o sorteio está liberado e que a Mamãe Noel **já abriu** o presente (passo 5).
- [ ] Clique em **Refazer sorteio** no painel.
- [ ] No celular simulado, escolha **Ver como** na Mamãe Noel. Aparece o alerta **"O sorteio foi refeito!"** com o botão **Sortear meu novo Amigo Secreto**.
- [ ] Clique no botão: aparece a caixa de presente de novo. Abra e confira que o resultado **valeu a nova rodada**.
- [ ] Teste também uma pessoa que **nunca abriu**: depois do refazer, ela vai **direto** para a caixa de presente, sem alerta.
- [ ] Deixe o celular simulado aberto na tela de resultado e clique em **Refazer sorteio**: a tela muda **sozinha** para o alerta.

## 9. Limites e mensagens de erro

- [ ] Clique em **Remover** até sobrarem **2 pessoas**: os botões **Iniciar/Refazer sorteio** ficam desativados e aparece "São necessárias pelo menos 3 pessoas para sortear".
- [ ] Clique em **Adicionar participante fictício** para voltar a 3. O sorteio funciona com **3 pessoas**.
- [ ] Clique em **Reiniciar simulação**: tudo volta ao começo (5 personagens, **Preparando**, rodada 0, sem cartão de status) e o celular volta para a tela do código.
- [ ] Clique em **Adicionar participante fictício** mais de 5 vezes: os nomes não se repetem (ex.: "Pinheirinho 2").

> Os erros de validação (alguém tirando a si mesmo, duplicados, par fechado A↔B, falha ao gravar) não dá para provocar pela tela, porque o sorteio sempre gera um resultado correto. Eles estão cobertos pelos testes automáticos (`npm test`).

## 10. Celular e acessibilidade

- [ ] Reduza a janela para cerca de **360 px** de largura (F12 → ícone de celular): nada corta nem sai da tela, e todos os botões continuam grandes.
- [ ] Navegue só com **Tab**, **Enter** e **Esc**. Todo botão fica com contorno visível ao receber o foco.
- [ ] Os textos são legíveis e o checklist do cartão de status não depende só da cor (cada item tem ✓ ou ✗).

## 11. Zero impacto no real (o mais importante)

- [ ] Saia do simulador pelo botão **Sair do simulador**.
- [ ] Confira que o painel real está **igual ao anotado no passo 0**: mesmo status, mesma rodada, mesma quantidade de participantes.
- [ ] Em **Application → Local Storage**, as chaves `amigo-secreto:` têm os **mesmos valores** de antes (em especial `amigo-secreto:ultimo`, `amigo-secreto:confirmados` e `amigo-secreto:som`).
- [ ] No painel real **não** aparece o cartão de "Status do sorteio" gerado pela simulação.
- [ ] (Extra) Abra o link real de um participante: ele continua vendo a tela correta para o estado real, sem nenhum rastro da simulação.
- [ ] O Console termina **sem erros**.

## Resultado do teste

| Item | OK? | Observações |
|---|---|---|
| 1. Entrada e faixa de aviso | | |
| 2. Base da simulação | | |
| 3. Antes do sorteio | | |
| 4. Iniciar o sorteio | | |
| 5. Presente e resultado | | |
| 6. Todos os participantes | | |
| 7. Pausar, entrar e sair | | |
| 8. Alerta de refeito | | |
| 9. Limites e erros | | |
| 10. Celular e acessibilidade | | |
| 11. Zero impacto no real | | |

Se algum item falhar, anote a tela, os passos e a mensagem do Console (F12) para corrigir.
