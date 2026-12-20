# 03 — ESTAT ACTUAL I FULL DE RUTA (ROADMAP)

**Projecte:** Visor Privat de Finances Familiars  
**Versió actual en funcionament:** `v0.3` (**En Producció** a GitHub Pages)  
**Última actualització:** Desembre 2026 — Pas a Producció completat

---

## 1. Fotografia de l'Estat Actual (`v0.3` en Producció)

El sistema opera com a eina principal en **Producció** (després de promoure els fulls validats del Sandbox conservant-ne els identificadors interns i arxivar amb protecció d'escriptura els Diaris històrics antics).

### Fites consolidades (`v0.1` $\rightarrow$ `v0.3`)
- **Arquitectura, velocitat i privadesa (`v0.2`):**
  - Allotjament estàtic gratuït a GitHub Pages (11 fitxers ES Modules sense compilació) + lectura directa via Google Sheets API v4 (`values:batchGet`) + memòria cau `IndexedDB` (`< 0,2 s` en obrir, `~1–2 s` sincronització completa des de 2014+).
  - Doble cadenat de privadesa (OAuth2 en mode `Testing` per als 2 comptes autoritzats amb *Billing* desactivat + permisos de Google Drive) i zero dades personals o IDs al codi.
  - Governança 100% a les taules del `Nucli` (`Contrapart` a `Diccionari`, `Bossa imprevistos` a `Pressupost`, `URL_*` a `Config`).
- **Comprensió de la despesa i usabilitat (`v0.3`):**
  - ***Drawer* multinivell:** navegació progressiva `Grup` $\rightarrow$ `Categoria` $\rightarrow$ `Moviments` amb botó `←`, fil d'Ariadna clicable, focus per defecte en `Despeses` quan es barregen signes, filtres unificats i agrupació directa pel camp `Concepte`.
  - **Capçalera neta i avisos diferenciats:** navegador `‹ Mes Any ▾ ›` + botó `Avui`, menú col·lapsat `⋯`, i separació entre **Alarmes del sistema (`⚠`)** (desquadres de conciliació, categories desconegudes/buides i Diaris amb $>15$ dies sense moviments) i **Seguiment de pressupost (`🎯`)**.
  - **Cost de vida i comparativa visual (`3. Comparatives`):** targetes superiors en `€/mes` sobre mesos tancats (`12m` desglossat en Fix/Variable/Bosses, `3m`, `6m` i estalvi mitjà), rànquing visual cara a cara d'Ingressos i Despeses amb *Bullet Bars* (imports visibles, icones homogènies i marca de referència a 3 anys) i gràfica interactiva de *"Cursa anual (vs. últims 3 anys)"* / *"Últims 18 mesos"*.
  - **Explorador positiu i agrupat (`4. Explorador`):** commutador `Columnes` | `Àrea apilada` sempre en magnitud positiva (`+€`, acumulat continu per defecte o reinici anual) i taula inferior agrupada desplegable sobre tot el conjunt filtrat.

---

## 2. Operativa de Manteniment Segura en Producció

Quan en el futur es vulgui provar una nova versió amb canvis d'estructura al `Nucli` sense afectar el dia a dia:
1. Fer una còpia puntual només del fitxer `Nucli` a Google Drive (p. ex. `Nucli_Test`) — com que només llegeix dels Diaris via `IMPORTRANGE`, pot importar dels Diaris reals sense alterar-los.
2. Afegir temporalment el perfil `Test` des de `⋯` $\rightarrow$ `⚙️` a la Web App per validar-hi els canvis abans d'aplicar-los al perfil `Producció`.

---

## 3. Roadmap Evolutiu (Properes Versions)

### Backlog menor i idees aparcades (`v0.3.x`)
- **Exportació ràpida a CSV / porta-retalls** dels moviments o agrupacions visibles actualment al *Drawer* o a l'*Explorador*.
- **Millora opcional de renovació silenciosa de sessió OAuth2** quan ha passat més d'1 hora amb la pestanya oberta.
- *(Aparcat per revisar més endavant si realment fa falta):* Normalització lleugera de comerços/botigues si l'agrupació literal per `Concepte` es queda curta en algun cas concret.

### `v0.4` / `v0.5` — Fase 2: Mòdul de Patrimoni i Inversions (`js/tab-patrimoni.js`)
- Nova pestanya dedicada (`5. Patrimoni`) desacoplada de la tresoreria líquida operativa:
  - Nova taula lleugera al `Nucli` (p. ex. `Patrimoni` o `Valoracions`) per registrar periòdicament el valor de mercat dels vehicles d'inversió (fons indexats, carteres, comptes remunerats, immobles i deute hipotecari pendent).
  - Creuament automàtic entre les aportacions netes històriques (`Tipus = Inversió` des de `Vista Global`) i el valor actual de mercat per calcular plusvàlues latents i rendibilitat.
  - Gràfica d'evolució del **Patrimoni Net Familiar** ($\text{Actius líquids} + \text{Inversions} + \text{Immobles} - \text{Deute}$) i distribució d'actius (*Asset Allocation*).

### `v1.0` — Fase 3: Sistema Consolidat i Tancament Anual
- Vista d'assistent de **Tancament Anual** (fotografia executiva d'ingressos, cost de vida per bloc, compliment de pressupost, taxa d'estalvi real i variació del patrimoni net de l'any, llesta per imprimir/desar en PDF).
- Comparativa plurianual d'evolució de taxa d'estalvi i independència financera.

---

## 4. Registre de Versions (Changelog)

| Versió | Data | Resum de canvis principals |
| :--- | :--- | :--- |
| **`v0.1`** | Fase inicial | Prototip funcional monolític en Google Apps Script (`Code.gs` + `Index.html`) amb les 4 pestanyes base connectades a Sandbox. |
| **`v0.2`** | Consolidació base | Migració a **GitHub Pages + Google Sheets API v4 + `IndexedDB`** (d'obertura en 43 s a `< 0,2 s` cau / `~1,5 s` sync); arquitectura modular d'**11 fitxers ES Modules**; governança `Contrapart` i `Bossa imprevistos`; mòbil zero-scroll amb barra inferior i *scroll-hide*; mode discreció (`👁️`) i tooltips (`ⓘ`). |
| **`v0.3`** | Desembre 2026 (Producció) | **Pas a Producció**; *Drawer* multinivell (`Grup` $\rightarrow$ `Categoria` $\rightarrow$ `Moviments` + `Concepte` + *breadcrumbs* + focus `Despeses`); capçalera compacta (`‹ Mes Any ▾ ›`, `Avui`, menú `⋯`) i separació d'alarmes `⚠` vs. pressupost `🎯`; `3. Comparatives` amb Cost de vida en `€/mes` (mesos tancats), *Bullet Bars* cara a cara i gràfica *Cursa 3 anys*; `4. Explorador` sempre en `+€` (`Columnes` / `Àrea apilada` contínua) i taula agrupada desplegable. |