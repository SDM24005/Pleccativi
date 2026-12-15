# Design dei Servizi – Design dell'Interfaccia 2

Repository delle esercitazioni realizzate durante la prima parte del corso **Design dei Servizi - Design dell'Interfaccia 2**, tenuto da **Leonardo Angelucci** e **Carlo Andrea Schlatter** ([unstated.co](https://unstated.co)) per il corso triennale dell'**ISIA U**.

**Autori:** Alessandro Soli, Samuele De March

---

## Descrizione degli sketch

### Grid 1
Griglia modulare in bianco e nero con elementi che si espandono e contraggono, alterando la percezione visiva di spessori e ingombri

### Grid 2
Griglia composta da sei righe di altezza scalare con moduli dagli angoli arrotondati, in cui la velocità e l'intensità del movimento aumentano al ridursi della riga

### Grid 3
Composizioni geometriche ricavate dalla variazione degli spessori di linee verticali e orizzontali

### Grid 4
Intersezioni tra linee verticali e orizzontali che creano pattern ipnotici 

### Animated Glyph 1
Animazione scalare della scritta ISIAU che alterna la disposizione dei caratteri tra un angolo ridotto e l'intero ingombro della colonna

### Animated Glyph 2
Animazione progressiva delle lettere ISIAU che genera un movimento ondulatorio discendente

### Animated Glyph 3 
Griglia dinamica che interagisce e modifica la dimensione delle lettere 

### Animated Glyph 4 
Quattro moduli di lettere con rotazioni alternate e opposte e variazione di dimensioni scattanti

### AI 1
Composizione tipografica in cui una colonna centrale genera un'onda ritmica regolabile in ampiezza e velocità tramite il movimento delle mani

### AI 2
Griglia controllata dall'apertura della bocca che espande due fronti opposti a gradini, invertendo progressivamente i colori di sfondo e lettere

### AI 3
L'interazione delle mani varia la dimensione e lo spessore della lettera e ne controlla il movimento  

### AI 4
Il tracciamento del dito indice deforma la struttura della griglia e altera le proporzioni delle lettere

---

## Percorsi

Le registrazioni degli sketch sono nella cartella `/Video`.

La versione in testo semplice delle descrizioni degli sketch si trova nel file `/Descrizione_Sketches.txt`.

Il codice degli sketch è suddiviso per tipologia nelle rispettive cartelle (`/Sketch_Griglia`, `/Sketch_Animated_Glyphs`, `/Sketch_AI`), al cui interno sono presenti le cartelle delle singole esercitazioni numerate da `1` a `4`. Ogni esercitazione contiene la seguente struttura:

```text
1/
├── assets/
│   ├── style.css
│   └── unica.woff2
├── index.html
└── script.js (presente negli sketch interattivi)