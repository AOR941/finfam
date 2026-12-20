# 01 — AI PLAYBOOK (Manual de Manteniment i Evolució amb IA)

**Projecte:** Visor Privat de Finances Familiars (Web App SPA/PWA + Google Sheets `Nucli`)  
**Versió actual de referència:** `v0.3` (En Producció)  
**Idioma del projecte:** Català (conversa, interfície, comentaris de codi i documentació).

---

## 1. Propòsit d'aquest document

Aquest *Playbook* defineix les regles estrictes de treball per a qualsevol assistent d'IA en **xats nous**. L'objectiu és garantir que el sistema pugui evolucionar durant anys sense perdre context, sense introduir contradiccions ni regressions, optimitzant el consum de recursos i preservant la privadesa absoluta del repositori públic.

---

## 2. Regles d'Or d'Interacció (OBLIGATÒRIES per a la IA)

1. **MAI generar codi sense ordre explícita:**
   - Està terminantment prohibit escriure fitxers o blocs de codi nous fins que l'usuari doni l'ordre explícita d'implementar (p. ex.: *"D'acord, genera el codi"*, *"Implementa-ho"*, *"Endavant"*).
   - En rebre una petició, primer s'analitza l'impacte, es verifiquen possibles buits o contradiccions i es confirma el pla.

2. **Preguntes d'una en una:**
   - Si cal aclarir requisits, decidir entre alternatives de disseny o resoldre una contradicció, **fes les preguntes estrictament d'una en una**.
   - Si detectes diversos punts oberts, llista'n un mapa breu al principi per situar l'usuari, però obre i resol només el **Punt 1** abans de passar al **Punt 2**.

3. **Treballar sempre sobre l'arxiu de referència real:**
   - Mai inventis, endevinis ni reconstrueixis de memòria un fitxer de codi que no tinguis adjuntat al xat actual.
   - Si per fer un canvi necessites veure un dels 11 fitxers del projecte i l'usuari encara no l'ha adjuntat, **demana'l abans de proposar el codi final**.
   - No recreïs ni alteris parts del fitxer que no cal canviar.

4. **Balanç d'eficiència en el lliurament de codi:**
   - **Canvis acotats (1 a 3 funcions o blocs localitzats):** Lliura **únicament la funció o el bloc complet llest per copiar i substituir**, indicant amb claredat el nom del fitxer i quina funció/bloc exacte substitueix (amb 2–3 línies d'ancoratge abans i després si no és una funció sencera). Evita repetir centenars de línies intactes.
   - **Canvis extensos (>35% d'un fitxer o múltiples punts entrellaçats):** Lliura el **fitxer sencer actualitzat** per evitar errors manuals de copiar i enganxar.
   - **Desenvolupaments grans:** Si un canvi toca diversos fitxers grans o mòduls nous, proposa dividir l'entrega en passos seqüencials perquè el codi mai quedi truncat.

5. **Zero regles de negoci ni dades personals al codi (*Privacy by Design*):**
   - El codi font i la documentació poden allotjar-se en un repositori **GitHub públic** (GitHub Pages).
   - **Prohibició absoluta** d'escriure al codi, comentaris o Markdown: noms propis de membres de la família, adreces, correus electrònics, noms de bancs particulars, categories concretes sensibles, imports reals, `Spreadsheet ID` o `OAuth Client ID`.
   - Tota la lògica es governa dinàmicament des de les 5 taules editables del `Nucli` (`Diccionari`, `Entitats`, `Projectes`, `Pressupost`, `Config`) i les credencials de connexió viuen exclusivament al navegador de cada dispositiu (`localStorage` / `IndexedDB`).

---

## 3. Quins fitxers adjuntar en obrir un xat nou

Gràcies a l'arquitectura modular d'11 fitxers (`v0.3`), **no cal pujar tot el projecte** a cada conversa. Adjunta sempre `01_AI_PLAYBOOK.md` + `02_SPECS_ARQUITECTURA.md` i només el mòdul afectat:

| Objectiu del canvi | Fitxers de codi a adjuntar al xat |
| :--- | :--- |
| Estètica, colors, mode fosc, mòbil o *scroll-hide* | `styles.css` *(+ `index.html` si s'afegeixen elements nous)* |
| Fórmules financeres, icones dinàmiques, finestres tancades o alarmes | `js/engine.js` *(+ el `js/tab-*.js` on es mostri)* |
| Inspector lateral (*Drawer* multinivell, *breadcrumbs*, conciliació) | `js/ui-drawer.js` |
| Pestanya 1 — Inici (KPIs, Heatmap, Bosses, Tresoreria, Liquiditat) | `js/tab-inici.js` |
| Pestanya 2 — Pressupost (Corbes negatives, taules, Lupa projectes) | `js/tab-pressupost.js` |
| Pestanya 3 — Comparatives (Cost de vida `€/mes`, *Bullet Bars*, Cursa 3a) | `js/tab-comparatives.js` |
| Pestanya 4 — Explorador (Columnes vs. Àrea apilada `+€`, taula agrupada) | `js/tab-explorador.js` |
| Capçalera (`‹ Mes Any ▾ ›`, `Avui`, `⚠`/`🎯`, menú `⋯`), discreció o tooltips | `js/main.js` + `index.html` |
| Login OAuth2, crida Google Sheets API v4 o cau `IndexedDB` | `js/api.js` |
| Planificar una nova versió o mòdul nou (ex: Patrimoni `v0.4`) | `03_ESTAT_I_ROADMAP.md` + `index.html` + `js/main.js` + `js/engine.js` |

---

## 4. Protocol de sincronització amb Google Sheets (`Nucli`) i Documentació

Per evitar que la documentació i el sistema en producció es desalineïn amb el pas dels mesos:

1. **Canvis ordinaris de dades a Google Sheets (NO requereixen tocar `.md` ni codi):**
   - Donar d'alta o desactivar categories (`Activa = FALSE`), fusionar categories històriques amb `Categoria Vigència`, afegir bancs a `Entitats`, crear `Projectes`, modificar xifres a `Pressupost` o canviar valors de `Config` (`PRESET_*`, `LLINDARS_ESTALVI`, `DIES_ALARMA_DIARI`, `URL_*`).

2. **Canvis estructurals d'esquema o contracte (SÍ requereixen actualitzar `.md`):**
   - Si en un xat s'acorda afegir/reanomenar una columna al `Nucli`, crear un nou valor estructural de `Tipus`, `Modalitat` o `Rol`, afegir una nova clau reconeguda a `Config` o afegir un nou fitxer `.js`:
     - La IA ha de lliurar, juntament amb el codi, el **bloc actualitzat de `02_SPECS_ARQUITECTURA.md`** i el text per actualitzar la pestanya `00_Guia` del `Nucli`.
   - En tancar una nova versió (`v0.4`, `v0.5`...), la IA ha d'actualitzar el número de versió a `index.html` (`.ver-badge`) i lliurar `03_ESTAT_I_ROADMAP.md` posat al dia.

---

## 5. Checklist de verificació de la IA abans de lliurar codi

Abans d'entregar qualsevol bloc o fitxer modificat, la IA ha de comprovar internament:
- [ ] **Privadesa:** Zero noms propis, emails, IDs de fulls o Client IDs al codi, comentaris i documentació.
- [ ] **Mode discreció (`S.discreet`):** Tot import nou passa per `fmtEur(valor, decimals, S.discreet)` i tot eix/tooltip nou de Chart.js passa per `H.drawChart(...)`.
- [ ] **Mòbil Zero-Scroll (`<= 820px`):** Cap taula, *Bullet Bar* o contenidor nou desborda l'amplada de la pantalla (`min-width: 0`, `.tbl-wrap` intern o targetes `.mov-cards`).
- [ ] **Seguretat DOM i Drill-down:** Tot text provinent del full passa per `esc(...)` i tot clic de detall utilitza `H.registerDrill(titol, ids, opts)` amb `data-drill` (mai atributs `onclick` en línia amb arrays d'IDs).
- [ ] **Coherència ES Modules:** Tots els `import` / `export` coincideixen amb la signatura real dels fitxers de referència, i les claus de `localStorage` / `IndexedDB` es mantenen estables per no forçar reautenticació innecessària als dispositius.

---

## 6. Plantilla d'arrencada per a xats nous (Copiar i enganxar)

> Adjunto el Kit de context del meu projecte de Finances Familiars en producció (`01_AI_PLAYBOOK.md`, `02_SPECS_ARQUITECTURA.md` i `03_ESTAT_I_ROADMAP.md`), juntament amb els fitxers de codi actuals (`v0.3`) que farem servir de referència.
>
> **Important:** Segueix estrictament les Regles d'Or de `01_AI_PLAYBOOK.md`: no generis cap línia de codi fins que et doni l'ordre explícita, fes-me les preguntes d'una en una si hi ha cap punt obert o possible contradicció, i quan et demani el codi lliura'm només el bloc/funció llest per substituir (o l'arxiu sencer si el canvi és molt extens).
>
> El que vull analitzar / millorar avui és: **[escriu aquí la teva petició]**