# 02 — SPECS I ARQUITECTURA TÈCNICA (`v0.3`)

**Projecte:** Visor Privat de Finances Familiars  
**Versió d'arquitectura:** `v0.3` (SPA / PWA modular a GitHub Pages + Google Sheets API v4 + `IndexedDB`)  
**Principi rector:** *Zero regles invisibles al codi.* Tota la classificació, pressupost, entitats, llindars i paràmetres es governen des de 5 taules a Google Sheets (`Nucli`).

---

## 1. Visió General i Topologia en 3 Capes

```
[ Capa 1: Entrada Operativa (Google Sheets) ]
   ├── Diari Individual 1   ──┐
   ├── Diari Individual 2   ──┼─► Només columnes brutes d'entrada (sense fórmules creuades)
   └── Diari Comú           ──┘
               │
               ▼ (IMPORTRANGE amb rang obert A2:K a pestanyes IMP_* dins del Nucli)
[ Capa 2: Governança i Consolidació — Fitxer "Nucli" (Google Sheets) ]
   ├── Vista Global  (QUERY que apila tots els IMP_* filtrant files buides)
   ├── Diccionari    (Mestre de categories, jerarquia, vigència, excepcions i contrapart)
   ├── Entitats      (Mestre de comptes bancaris, efectiu i comptes pont)
   ├── Projectes     (Etiquetes transversals i sèries interanuals)
   ├── Pressupost    (Matriu pressupostària anual global familiar)
   ├── Config        (Paràmetres visuals, llindars, alarmes, presets i enllaços URL_*)
   └── 00_Guia       (Documentació interna viva del full; no la llegeix l'app)
               │
               ▼ (HTTPS directe navegador ◄──► sheets.googleapis.com v4 + OAuth2)
[ Capa 3: Visor Web SPA / PWA (GitHub Pages — 11 fitxers estàtics) ]
   ├── Memòria cau local IndexedDB  ──► Obertura instantània (< 0,2 s)
   ├── Sincronització batchGet      ──► Descàrrega completa comprimida (~1–2 s)
   └── Motor financer al client     ──► Enriquiment al vol, analítica visual i Drawer multinivell
```

---

## 2. Seguretat, Privadesa i Emmagatzematge Local

1. **Repositori GitHub públic 100% anònim:**
   - GitHub Pages només serveix HTML, CSS i JS estàtics. Cap dada financera passa mai per GitHub.
   - El codi font i els documents `.md` no contenen cap nom personal, email, `Spreadsheet ID` ni `OAuth Client ID`.

2. **Doble cadenat d'accés a Google:**
   - **Cadenat 1 (OAuth2 Google Identity Services):** Projecte a Google Cloud Console amb facturació desactivada (*Billing disabled*), pantalla de consentiment en mode **`Testing`** i llista blanca a `Audience -> Test users` limitada exclusivament als dos comptes familiars autoritzats. Abast (*scope*) estricte de només lectura: `https://www.googleapis.com/auth/spreadsheets.readonly email`.
   - **Cadenat 2 (Permisos de Google Drive):** L'arxiu `Nucli` i els Diaris estan compartits únicament amb els dos comptes autoritzats; qualsevol altre token rep `403 Forbidden` de la infraestructura de Google.

3. **Persistència estable al navegador (claus compatibles `v0.2` / `v0.3`):**
   - *Nota arquitectònica:* Es mantenen les claus amb sufix `_v02` per garantir actualitzacions transparents entre versions sense perdre perfils ni memòria cau als dispositius.
   - `localStorage['ff_profiles_v02']`: Llista de perfils `{ id, name, clientId, spreadsheetId, email }` (permet alternar entre `Producció` i una còpia puntual `Sandbox` des de `⋯` $\rightarrow$ `⚙️`).
   - `localStorage['ff_active_prof_v02']`: ID del perfil actiu.
   - `localStorage['ff_tokens_v02']`: Token d'accés OAuth2 en memòria amb caducitat (~55 min).
   - `localStorage['ff_theme']`: `'light'` o `'dark'`.
   - `localStorage['ff_discreet_v02']`: `'1'` (imports ocults) o `'0'` (imports visibles).
   - `IndexedDB` (`ff_cache_db_v02` $\rightarrow$ store `nucli_payloads`, clau `spreadsheetId`): Guarda l'últim `rawPayload` complet retornat per l'API v4 per pintar l'aplicació a l'instant en obrir-la.
   - **Enllaç `#setup=<base64url>` per al mòbil:** Codifica `{ n, c, s }` al fragment `#` de la URL (que per estàndard HTTP no s'envia a cap servidor) i `consumeSetupHash()` l'importa a `localStorage` i neteja la barra d'adreces immediatament amb `history.replaceState`.

---

## 3. Contracte de Dades del `Nucli` (Google Sheets)

L'API descarrega les pestanyes amb `valueRenderOption = UNFORMATTED_VALUE` i `dateTimeRenderOption = SERIAL_NUMBER`. Els noms de pestanyes i capçaleres de columna es resolen de manera insensible a majúscules i accents mitjançant `normKey()`.

### 3.1. `Vista Global` (o la pestanya definida a `Config.PESTANYA_DADES`)
Consolida els moviments de tots els Diaris. Columnes llegides per nom de capçalera:

| Capçalera (`normKey`) | Tipus | Obligatòria | Semàntica i regles al motor (`js/engine.js`) |
| :--- | :--- | :---: | :--- |
| `Procedència` (`procedencia`) | Text | Sí | Identificador del Diari d'origen (ex: `Comú` o nom del titular). |
| `Entitat` (`entitat`) | Text | Sí | Nom del banc, caixa d'efectiu o entitat pont. Es creua amb `Entitats` per la clau `Procedència\|\|Entitat`. |
| `Data Moviment` (`data moviment`) | Data | Sí* | Data real de l'apunt bancari. Usada per a l'alarma d'actualització dels Diaris i el `Saldo banc avui` (quan `Crèdit` és buit). |
| `Data Valor` (`data valor`) | Data | Sí* | Data d'imputació analítica i pressupostària (`any`, `mes`, `ym`). *Si falta una de les dues dates, s'usa l'altra com a suplent.* |
| `Concepte` (`concepte`) | Text | No | Descripció bancària o manual del moviment. Agrupable literalment al *Drawer* i a l'*Explorador*. |
| `Crèdit` (`credit`) | Data | No | Data de liquidació/càrrec de targeta de crèdit. Si `Crèdit > avui`, l'apunt encara no resta del `Saldo banc avui` i apareix a *Crèdit pendent de càrrec*. |
| `Import` (`import`) | Número | Sí | Positiu (`+`) per a entrades, negatiu (`-`) per a sortides. S'arrodoneix a 2 decimals. |
| `Categoria` (`categoria`) | Text | Sí | Categoria original anotada al Diari. Es creua al vol amb `Diccionari` (si és buida o inexistent, dispara una alarma de sistema `⚠`). |
| `Comentaris` (`comentaris` / `comentari`) | Text | No | Detall lliure (útil per agrupar viatges o encàrrecs a Reemborsables i al *Drawer*). |
| `Projecte` (`projecte`) | Text | No | Etiqueta transversal definida a `Projectes`. |
| `Excepció` (`excepcio`) | Text | No | Valors reconeguts: `""` (operatiu), `"Imprevist"`, `"Extraordinari"`. Si està buida, hereta `Excepció per defecte` del `Diccionari`. |

> **Conversió de dates (`toISODate`):** Amb `SERIAL_NUMBER`, Google Sheets envia dies des de l'època `1899-12-30 UTC`. El motor calcula `Date.UTC(1899, 11, 30) + Math.floor(serial + 1e-9) * 86400000` i n'extreu `YYYY-MM-DD`, eliminant qualsevol desfasament per fus horari o canvi d'hora (DST).

### 3.2. `Diccionari` (Mestre de categories i iconografia dinàmica)
| Columna | Valors / Regla |
| :--- | :--- |
| `Categoria` | Clau primària que coincideix amb el valor escrit als Diaris. Mai s'esborra una categoria amb històric; es passa a `Activa = FALSE`. |
| `Grup` | Nivell intermig d'agrupació i unitat principal de pressupostació (ex: `02.01-Supermercat`). |
| `Àrea` | Macro-bloc temàtic (ex: `00-Ingrés`, `01-Casa`, `02-Alimentació`...). |
| `Estructura` | `Fix`, `Variable` o buit (en traspassos). Forma part de la clau pressupostària `Grup + Estructura`. |
| `Necessitat` | `Bàsica`, `Comfort`, `Extra` o buit. Filtrable a l'Explorador. |
| `Tipus` | Govern financer del moviment: **`Ingrés`**, **`Despesa`**, **`Traspàs Comú`**, **`Traspàs propi`**, **`Reemborsable`**, **`Inversió`**. |
| `Activa` | `TRUE` / `FALSE` (alimenta validació de dades als Diaris per no mostrar categories obsoletes). |
| `Categoria Vigència` | Reclassifica o fusiona categories antigues al vol sense tocar l'històric dels Diaris: el motor resol `dOrig['categoria vigencia']` i adopta el `Grup`, `Àrea`, `Estructura`, `Necessitat` i `Icona` de la categoria vigent. |
| `Excepció per defecte` | Si un moviment no té `Excepció` explícita al Diari, hereta aquest valor (p. ex. `Extraordinari`). |
| `Icona` | Emoji identificador. A `v0.3`, el motor deriva automàticament `grupIconMap` i `areaIconMap` a partir de la primera icona activa de cada `Grup` i `Àrea` per garantir iconografia homogènia a totes les vistes sense regles al codi. |
| `Descripció` / `Exemples` | Documentació d'ús al full. |
| `Contrapart` | Indica el Diari contrapart en categories amb `Tipus = Traspàs Comú` perquè el motor desglossi dinàmicament les parelles de conciliació (`Diari_X ↔ Comú`). |

### 3.3. `Entitats` (Mestre de comptes i ponts)
- Columnes: `Procedència`, `Entitat`, `Rol` (**`Banc`**, **`Efectiu`**, **`Pont`**), `Activa` (`TRUE`/`FALSE`), `Icona`, `Notes`.
- Les entitats amb `Rol = Pont` s'exclouen sempre de la Tresoreria i de la gràfica de Liquiditat, i s'auditoren automàticament al *Control de Conciliació de Traspassos*.
- Les entitats amb `Rol <> Pont` i `Activa = TRUE` es mostren sempre a Tresoreria encara que tinguin saldo `0,00 €`.

### 3.4. `Projectes` (Lupa transversal i sèries)
- Columnes: `Projecte`, `Sèrie`, `Any`, `Pressupost`, `Actiu` (`TRUE`/`FALSE`), `Icona`, `Notes`.
- Agrupa moviments etiquetats amb `Projecte` sense tallar pel 31 de desembre i **no duplica** ni resta del pressupost global de `Pressupost`. El camp `Sèrie` permet comparar edicions successives a `3. Comparatives`.

### 3.5. `Pressupost` (Matriu anual familiar)
- Columnes: `Any`, `Grup`, `Estructura`, `Modalitat`, `Bossa Anual`, `Gen`..`Des`, `Total Any`, `Referència...`
- **Clau funcional:** `Any + Grup + Estructura`.
- **Valors de `Modalitat`:** `Ingrés mensual`, `Fix mensual`, `Variable mensual`, `Bossa anual` i `Bossa imprevistos` (amb compatibilitat retroactiva automàtica).
- **Fórmules internes al full `Pressupost`:** usar `=IF(LEFT(D2;5)="Bossa"; E2; SUM(F2:Q2))` a `Total Any` i el comodí `"Bossa*"` als `SUMIF` de totals.
- **Fallback d'anys sense pressupost:** `getBudgetForYear(model, yr)` aplica la plantilla de l'any pressupostat més proper (`isFallback = true`) i mostra un avís ambre.

### 3.6. `Config` (Paràmetres generals)
| Clau | Exemple / Format | Funció |
| :--- | :--- | :--- |
| `APP_TITOL` | `Finances Familiars` | Títol a la capçalera. |
| `LLINDARS_ESTALVI` | `0,10,20` | Percentatges d'estalvi per dibuixar els llindars a la corba anual de `2. Pressupost`. |
| `DIES_ALARMA_DIARI` | `15` | *(Opcional, `v0.3`)* Nombre màxim de dies sense moviments en un Diari actiu abans d'encendre l'alarma `⚠` (per defecte `15`). |
| `PRESET_1..9_NOM` | `Casa` | Etiqueta dels botons ràpids a `4. Explorador` (fins a 9 presets). |
| `PRESET_1..9_FILTRE` | `Area=01-Casa` | Expressió `Camp=Valor` separada per `;` (`Tipus`, `Area`, `Grup`, `Categoria`, `Estructura`, `Necessitat`, `Projecte`). |
| `ANY_INICI_HEATMAP` | `2021` | Primer any visible per defecte al Mapa de calor (ampliable a 2014+ amb un clic). |
| `TEMA_DEFECTE` | `light` / `dark` | Tema visual inicial si el navegador encara no té preferència desada. |
| `PESTANYA_DADES` | `Vista Global` | *(Opcional)* Nom exacte de la pestanya consolidada de moviments. |
| `URL_*` | `https://docs.google.com/...` | Qualsevol clau que comenci per `URL_` es llegeix i mostra dinàmicament dins `⋯` $\rightarrow$ `Fulls`. |

---

## 4. Lògica Financera i Comportament Visual (`v0.3`)

### 4.1. Capçalera Compacta, Navegador Temporal i Separació d'Avisos (`⚠` vs. `🎯`)
- **Vista directa de la barra superior:**
  - Navegador temporal unificat **`‹` `Mes Any ▾` `›`** (amb salt automàtic d'any i desplegable directe d'anys i 12 mesos) + botó **`Avui`** (visible només quan es consulta un mes/any diferent de l'actual).
  - Xip **`👤 Diari ✕`** (visible únicament quan hi ha un filtre de Diari individual actiu, per tornar a `Família` d'un clic).
  - Accions ràpides: Discreció (`👁️`), Tema clar/fosc (`🌓`), Sincronitzar (`↻`), indicadors `⚠`/`✓` i `🎯`, i menú **`⋯`** (que encapsula el selector de Diari, accés a `Fulls`, obertura de Conciliació, `⚙️ Perfils` i hora d'última sincronització).
- **Separació estricta entre Alarmes del sistema i Seguiment de pressupost:**
  1. **Alarmes del sistema (`⚠` / `✓ Al dia`):** Només s'activa per anomalies o tasques de manteniment als fulls:
     - Desquadre de conciliació de traspassos o comptes pont ($\ge 0,05\text{ €}$).
     - Moviments amb categoria buida o desconeguda al `Diccionari` (`m.unknownCat === true`, clicables directament al *Drawer*).
     - Diaris amb comptes actius que superen `DIES_ALARMA_DIARI` (`15` dies per defecte) des de l'última `Data Moviment`.
     - El desplegable mostra sempre a sota l'estat d'actualització de cada Diari.
  2. **Seguiment de pressupost (`🎯`):** Píndola independent (oculta si tot va dins de límit) que informa sense to d'error quan el Disponible variable del mes seleccionat és $< 0\text{ €}$ o quan alguna Bossa anual de l'any supera l'import pressupostat.

### 4.2. Govern del filtre `Procedència`, Tresoreria i Conciliació (`1. Inici`)
- **Vista `Família (Tots)` vs. Diari individual:** En vista familiar, les 4 targetes d'`1. Inici` mostren *Disponible variable*, *Marge diari (`€/d`)*, *Arrossegament YTD* i *Estalvi operatiu YTD*. En filtrar un Diari individual, muten al flux real del Diari (*Ingressos propis*, *Despesa directa*, *Traspàs Comú*, *Flux net*), mentre que *Bosses anuals* i `2. Pressupost` es mantenen sempre familiars amb avís.
- **Tresoreria, Crèdit i Reemborsables:** Ordenació per `Saldo`, `Compte` o `Persona`; *Crèdit pendent* (`m.credit > avui`) desglossat per `Data + Procedència + Entitat`; *Reemborsables* agrupat per `Categoria` a escala familiar amb selector `Últims 12m` / `Any` / `Tot 2014+`.
- **Conciliació:** Oculta per defecte els anys quadrats a `0,00 €` (`< 0,02 €`).

### 4.3. Convenció Gràfica per Pestanya (`v0.3`)
- **`2. Pressupost` (Corbes acumulades en pendent negatiu `0 €` $\rightarrow$ `-€`):**
  - Tant *Ritme mensual* (`Variable mensual`, amb opció d'incloure `Fix`) com *Ritme anual* (`Fix + Variable + Bosses + Imprevistos` contra llindars d'estalvi) baixen des de `0 €` cap a valors negatius (`scales.y.max = 0`). Mantenir la corba per sobre de la diagonal/llindar indica ritme favorable.
- **`3. Comparatives` i `4. Explorador` (Magnitud sempre positiva `+€`):**
  - Totes les barres, *Bullet Bars*, corbes de "Cursa anual" i gràfiques d'**Àrea apilada** d'exploració converteixen les despeses a magnitud positiva (`+€`) per facilitar la lectura de volum i composició.

### 4.4. Cost de Vida Mensual i Comparativa Visual (`3. Comparatives`)
- **Finestres de mesos tancats (`getClosedMonthsWindow`):** Si el període seleccionat correspon al mes actual encara obert (o futur), les mitjanes mòbils de `3m`, `6m` i `12m` prenen com a ancoratge l'**últim mes complet tancat** per evitar que un mes a mitges rebaixi artificialment el cost de vida. Si es consulta un mes passat ja tancat, l'ancoratge és aquell mateix mes.
- **Franja superior "Cost de vida (`€/mes`)":**
  1. *Cost de vida mitjà (12m):* despesa mensual no extraordinària desglossada en $\text{Fix} + \text{Variable quotidià} + \text{Bosses i Imprevistos prorratejats}$.
  2. *Pols recent (3m):* mitjana dels últims 3 mesos tancats i $\Delta\%$ vs. 12m.
  3. *Tendència semestral (6m):* mitjana dels últims 6 mesos tancats i $\Delta\%$ vs. 12m.
  4. *Estalvi mensual mitjà (12m):* $\text{Ingressos mitjans}_{12m} - \text{Cost de vida}_{12m}$ i taxa d'estalvi $\%$.
- **Cos central amb commutador `📊 Visual` (defecte) | `🔢 Taula`:**
  - En **`📊 Visual`** (amb selector `📆 Acumulat Any YTD` | `📅 Aquest Mes` i nivell `Àrea / Grup / Categoria`): rànquing cara a cara de **Principals Despeses** i **Principals Ingressos** mitjançant *Bullet Bars* amb icona derivada del `Diccionari`, import actual i píndola `%` visibles a la dreta, marca vertical (`|`) de referència (mitjana `Gen–Mes` dels **3 anys anteriors** amb dades en vista anual; mitjana 12m tancats en vista mensual) i detall dels 3 anys al *tooltip*.
  - **Gràfica evolutiva connectada:** Seleccionant qualsevol fila del rànquing es filtra la gràfica inferior: en vista anual dibuixa la **"Cursa anual"** (`Gen–Des` acumulat de l'any seleccionat contra les 3 corbes dels últims 3 anys i la seva mitjana puntejada); en vista mensual dibuixa el **"Pols dels últims 18 mesos"** amb el mateix mes de l'any anterior destacat i línia de mitjana 12m.
  - En **`🔢 Taula`**: comparativa en `€/mes` (`Mes`, `3m`, `6m`, `12m`, `Any - 1`, `Tendència 3m vs 12m`) o en `Totals anuals`. Es mantenen a sota les *Sèries de Projectes* i la *Matriu 12m de Despesa Fixa*.

### 4.5. Explorador Positiu i Desglossament Agrupat (`4. Explorador`)
- **Gràfic dinàmic (`+€`):** Commutador **`📊 Columnes`** | **`📈 Àrea apilada`**. En `Àrea apilada`, acumula per defecte de forma **contínua** al llarg de tot el rang `Des de – Fins a` (amb selector per canviar a *Reinici anual Gen–Des*). En desglossar per dimensió, apila el Top 9 + sèrie `Altres` perquè el sostre coincideixi sempre amb el total real filtrat.
- **Taula inferior agrupada i desplegable:** Opera sobre **tots** els moviments filtrats (sense límit de 250), amb agrupació automàtica segons la profunditat del filtre o manual (`Àrea`, `Grup`, `Categoria`, `Concepte`, `Projecte`, `Any`, `Llista plana`), mostrant import, `%` amb barra, mitjana `€/mes`, desplegament *inline* de subnivells i drecera `↗` al *Drawer*.

### 4.6. Inspector Multinivell (*Drawer* — `js/ui-drawer.js`)
- **Escala jeràrquica intel·ligent (`stack`):**
  - Navega progressivament `Grup` $\rightarrow$ `Categoria` $\rightarrow$ `Moviments` (salta automàticament els nivells que només tenen 1 valor únic al conjunt d'entrada; si només hi ha $\le 3$ moviments, obre directament el llistat).
  - Píndoles d'agrupació ràpida a qualsevol nivell: **`Grup`**, **`Categoria`**, **`Concepte`** (agrupació literal pel concepte bancari), **`Compte`**, **`Comentari`** o **`📋 Moviments`**.
- **Navegació i focus de signe:**
  - Botó **`←`** a la capçalera + **fil d'Ariadna (*breadcrumbs*)** clicable per tornar a qualsevol pas anterior.
  - Quan el conjunt barreja entrades i sortides (p. ex. des d'una cel·la del Mapa de calor) i no prové d'un compte/reemborsable (`preserveMixedSign !== true`), selecciona per defecte **`Despeses (-)`** dins el commutador `Despeses | Ingressos | Tot` perquè els percentatges de pes siguin 100% coherents.
  - Barra unificada de cerca (`🔍`), subfiltres dinàmics i xips actius (`✕`) present tant a les vistes agrupades com al detall paginat de moviments.

---

## 5. Arquitectura Modular dels 11 Fitxers (`v0.3`)

| Fitxer | Línies aprox. | Responsabilitat i exports principals |
| :--- | :---: | :--- |
| `index.html` | ~470 | Estructura DOM (`v0.3`), nova capçalera (`‹ Mes Any ▾ ›`, `Avui`, `⚠`, `🎯`, menú `⋯`), pestanyes 1–4, *Drawer* amb botó `←`, modal `#setup-modal` i popovers. |
| `styles.css` | ~1520 | Variables CSS clar/fosc, capçalera compacta i popovers, *breadcrumbs* del *Drawer*, *Bullet Bars* amb marca de referència i graelles mòbils zero-scroll (`<= 820px`). |
| `manifest.json` | ~20 | Metadades PWA (`display: standalone`) i icona SVG integrada. |
| `js/api.js` | ~350 | Perfils a `localStorage`, `#setup` hash, `IndexedDB`, OAuth2 GIS i `fetchNucliData` (`values:batchGet`). |
| `js/engine.js` | ~685 | Motor pur: `buildModel` (amb `grupIconMap`, `areaIconMap`, `getItemIcon` i `unknownCat`), `getBudgetForYear`, `getClosedMonthsWindow`, `calcConciliacio`, `calcHeaderStatus` (`systemAlarms` + `budgetAlerts`). |
| `js/ui-drawer.js` | ~845 | Inspector multinivell amb pila d'historial, *breadcrumbs*, commutador `Despeses/Ingressos/Tot`, agrupació per `Concepte` i conciliació sense zeros. |
| `js/tab-inici.js` | ~575 | Pestanya 1: KPIs adaptatius, Bosses, Heatmap, Tresoreria + Crèdit + Reemborsables i gràfic de Liquiditat. |
| `js/tab-pressupost.js` | ~295 | Pestanya 2: Corbes negatives mensual/anual, taules Variable/Fix/Bosses i Lupa de Projectes. |
| `js/tab-comparatives.js` | ~765 | Pestanya 3: Franja Cost de vida (`€/mes` tancats), rànquing visual *Bullet Bars* (Ingressos i Despeses), gràfica "Cursa 3 anys" / "18 mesos", taula opcional, Sèries i Matriu Fixa 12m. |
| `js/tab-explorador.js` | ~515 | Pestanya 4: Filtres en cascada, presets, gràfic `+€` (`Columnes` vs. `Àrea apilada` contínua/YTD) i taula inferior agrupada desplegable. |
| `js/main.js` | ~815 | Estat central `S`, navegador temporal, panells `⚠` / `🎯` / `⋯`, `registerDrill`, `drawChart` (discreció + tema), *scroll-hide*, tooltips i gestió de perfils. |