# Nauticlus: The Abyssal Autoclave

An original two-node underwater science-fiction game built with HTML, CSS, and Canvas JavaScript.

## Play

Open `index.html` directly in a modern browser, or deploy the repository as a static GitHub Pages site.

## Controls

- **W / A / S / D** or **Arrow keys** — move the dive craft
- **Shift** — focus movement
- **Mouse / touch** — steer and thrust toward the pointer
- **P** or **Escape** — pause or resume
- **H** — open instructions
- **C** — open or close the autoclave console
- **T** — load the core tray
- **Alt + 1 / 2 / 3** — open or close pressure valves
- **I** — initiate the sterilization cycle
- **R** — restart the expedition

## Gameplay

1. Launch from the title screen and close the expedition briefing.
2. Navigate to **Node I** and establish the chamber link.
3. Load the core tray and open all three pressure valves.
4. Balance chamber ballast and set safe pressure and temperature targets.
5. Initiate the sterilization cycle.
6. Complete the tray successfully, then travel to **Node II**.

## Safety and progression

- Hull integrity reaches zero: the vessel is lost and the failure screen appears.
- Severe ballast imbalance prevents sterilization.
- Invalid pressure or temperature targets mark the tray as failed.
- Crush-depth bands, collisions, and hazards reduce hull integrity.
- Victory requires both nodes and a completed sterilization cycle.

## Local development

No dependencies or build tools are required:

```powershell
node -e "const http=require('http'),fs=require('fs'),path=require('path');const root=process.cwd();http.createServer((req,res)=>{const p=path.join(root,req.url==='/'?'index.html':decodeURIComponent(req.url.slice(1)));fs.readFile(p,(e,d)=>{if(e){res.writeHead(404);res.end('Not found');return;}res.end(d);});}).listen(8080,'127.0.0.1',()=>console.log('Nauticlus: http://127.0.0.1:8080'));"
```

Visit `http://127.0.0.1:8080/`.

## Deployment

The included GitHub Actions workflow uploads the repository as a static Pages artifact whenever `main` is updated.

GitHub Pages setup:

1. Open the repository **Settings**.
2. Open **Pages**.
3. Set **Source** to **GitHub Actions**.
4. Push to `main`.
5. Open the published URL from the workflow summary.
