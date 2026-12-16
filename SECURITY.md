# Segurança

## Como reportar

- Abra uma issue em https://github.com/jaramelo/SF/issues (template de Bug) ou, para falhas sensíveis, um aviso privado em Security Advisories do repositório.
- Inclua versão, passos para repetir e o contexto do relatório in-game (F8).

## Modelo de ameaça

O jogo é um cliente: não há contas, servidor de dados nem banco. As entradas não confiáveis são:

1. **Save importado** (arquivo `.json` da galeria de cidades).
2. **Snapshot do PvP** (o anfitrião envia o estado inteiro para ressincronizar).
3. **Mods** (JSON carregado do disco e mesclado nas tabelas).
4. **Relay multiplayer** (qualquer pessoa pode conectar numa sala).

## O que já é feito

- **Sem `eval`/`new Function`**; conteúdo é dado, não código.
- **Saneamento de `__proto__`/`constructor`/`prototype`** em saves, snapshots e na mesclagem de mods (`sanitizeData` em `core.js` + guarda no `mergeInto`), impedindo *prototype pollution*.
- **`noopener`** em links abertos pelo jogo.
- **Relay com limites**: tamanho máximo de mensagem e de buffer, número de salas, nome de sala, taxa de mensagens por conexão, derrubada de frames inválidos e opção `MP_ALLOW_ORIGIN` para restringir a origem.
- **Sem segredos no repositório** (chaves/tokens não são necessários para rodar ou publicar).
- Textos vindos de dados são escapados na renderização do log e dos painéis principais.

## Limites conhecidos (por desenho)

- **PvP confia no adversário**: o lockstep executa comandos do outro jogador; jogue com quem você conhece.
- **O relay vê o tráfego**: use `wss://` atrás de TLS e não trafegue dados pessoais.
- **`localStorage` não é cofre**: saves ficam no navegador e podem ser lidos por scripts da mesma origem.
- Saves importados podem conter textos arbitrários; são dados, mas evite abrir arquivos de origem desconhecida.

## Recomendações operacionais

- Ative 2FA nas contas GitHub e itch.io; nunca comite tokens.
- Não rode o relay como administrador; abra só a porta necessária e mantenha o Node atualizado.
- Publique sempre por HTTPS (GitHub Pages/itch.io já fazem isso).
