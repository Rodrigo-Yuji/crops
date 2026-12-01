# Planejador de Colheita Gigante — Don't Starve Together

Ferramenta web (sem login) para planejar canteiros de fazenda do DST que produzem **colheitas gigantes só com a combinação de sementes**, sem fertilizante.

**Acesse:** https://rodrigo-yuji.github.io/crops/

## O que faz

- **Canteiro editável:** grade de tiles de solo (até 8×8), cada um com 3×3 covas. Escolha uma semente e clique ou arraste; botão direito apaga.
- **Saldo de nutrientes por tile** (Fórmula, Composto, Esterco). O tile fica verde quando é autossustentável e vermelho quando consome mais do que devolve.
- **Regra de família:** marca as plantas que não têm 4 iguais (contando ela) a até 1 tile de distância.
- **Estação:** marca plantas fora da estação escolhida.
- **Combinações autossustentáveis:** lista as proporções que zeram os nutrientes de um tile, filtradas pela estação, e gera o canteiro automaticamente. Um otimizador reorganiza as covas dentro de cada tile para completar as famílias.
- **Salva sozinho** no navegador e gera um **link compartilhável** com o canteiro.

## Fontes

- [Farming (DST) — Don't Starve Wiki](https://dontstarve.wiki.gg/wiki/Farming_(DST))
- [The Starver's Guide to Self-Feeding Farms — Klei Forums](https://kleiforums.com/forums/topic/123986-the-starvers-guide-to-self-feeding-farms/)

Projeto de fã, sem ligação com a Klei Entertainment.

## Rodar localmente

São arquivos estáticos (`index.html`, `style.css`, `data.js`, `app.js`). Sirva a pasta com qualquer servidor estático, por exemplo:

```
python -m http.server 8000
```
