# Náš dům Fulnek — nasazení a zálohování

## Co je připraveno

- Vlastní PWA pro elektřinu, vodu, plyn, sazby a ceny v čase, zálohy, odečty, grafy, revize a samostatný kotel.
- Verze **1.0.1**: sazby a modelové údaje se načítají ze soukromého JSON, nejsou ve veřejném kódu.
- Soukromý JSON `Nas_dum_Fulnek_soukroma_zaloha.json` (nebo rozšířená verze s rozpočtem) **není součástí tohoto ZIPu**.
- SQL `cloud-setup.sql` a `kotel/cloud-setup.sql` pro nový, **oddělený** projekt Supabase. Oba SQL soubory mají zapnuté RLS a přístup pouze k vlastním záznamům.
- Šifrovaná denní záloha databázových snapshotů přes GitHub Actions. Po nastavení tajných hodnot uchovává 90 dní. Kód neobsahuje skutečné přístupové údaje.

## 1. GitHub (repozitář musí nejprve založit vlastník)

1. V účtu `mbiolek` otevřít https://github.com/new, název `nas-dum-fulnek`.
2. **Public** pro bezplatné GitHub Pages; do tohoto repozitáře nedávat osobní JSON, faktury ani hesla. Pro soukromé repo je u GitHub Free Pages nedostupné.
3. Rozbalit tento ZIP přímo do kořene repozitáře, nahrát všechny soubory, včetně `.github/workflows`.
4. Settings → Pages → Deploy from a branch → Branch: `main`, Folder: `/ (root)` → Save.
5. Po publikaci bude aplikace na https://mbiolek.github.io/nas-dum-fulnek/ . Toto je předpokládaná adresa, dokud není skutečně nasazena.
6. Na mobilu otevřít web a použít „Přidat na plochu“. Původní soukromý JSON importovat až **v aplikaci** na vlastním zařízení.

**Pozor**: GitHub u veřejného repozitáře po 60 dnech neaktivity automaticky vypne naplánované workflow. Zkontrolovat pravidelně v Actions, nebo zálohovací workflow umístit do vlastního soukromého repozitáře.

## 2. Supabase (jen pro tento dům; nikdy ne ve školní databázi)

1. Na https://supabase.com/dashboard vytvořit samostatný projekt `nas-dum-fulnek` ve zvolené organizaci a EU regionu.
2. Database → SQL Editor: spustit `cloud-setup.sql` a `kotel/cloud-setup.sql`.
3. Authentication → vytvořit soukromý účet, vypnout veřejnou registraci, nechat ověřování přihlášení.
4. V aplikaci → Zálohy nastavit **Project URL** a **publishable** (`sb_publishable_...`) key. Nikdy tam nevkládat tajný `sb_secret_...` klíč. Přihlásit se ke svému účtu a zkontrolovat stav potvrzené cloudové zálohy.
5. Modul kotle má vlastní cloudové přihlášení. Hlavní aplikace zároveň ukládá kopii jeho dat při návratu z kotle.

**Omezení v1.0**: Cloud je verzovaný archiv snapshotů, nikoliv obousměrná živá synchronizace. Změny na druhém zařízení se bez ruční obnovy nesloučí. Připomínky se ukazují při otevření aplikace / přes export kalendáře, nikoliv jako systémové push zprávy.

## 3. Denní šifrované zálohy (až po založení repozitáře a Supabase)

1. Supabase → Project Settings → API Keys: vytvořit/načíst serverový **secret key** (`sb_secret_...`) pro zálohování. NIKDY nezadávat do PWA, do souborů ani sem do chatu.
2. GitHub repo → Settings → Secrets and variables → Actions → New repository secret. Přidat:
   - `SUPABASE_URL` = URL projektu, např. `https://xxxxxxxx.supabase.co`.
   - `SUPABASE_BACKUP_KEY` = tajný serverový `sb_secret_...` klíč.
   - `BACKUP_PASSPHRASE` = **silné unikátní heslo alespoň 20 znaků**, uložené v soukromém správci hesel. Bez něj se soubory nedají obnovit.
3. GitHub → Actions → „Denní šifrovaná záloha domu“ → Run workflow.
Po úspěšném ručním testu nastav v Settings → Secrets and variables → Actions → Variables proměnnou `BACKUP_ENABLED` na `true`, tím aktivuješ plán.
4. Po úspěchu stáhnout první `.ndfbackup` v běhu jako Artifact a **otestovat obnovu** (níže). Teprve pak považovat zálohu za funkční.
5. Workflow poběží denně kolem 03:27 českého zimního času / 04:27 letního času (pokud ho GitHub nespustí později). Uchování je **90 dní**, poté GitHub archiv automaticky odstraní. Chybný běh neznamená úspěšnou zálohu.

Oproti běžným automatickým snapshotům v aplikaci je tato záloha šifrovaná a uložená mimo Supabase. Její archiv GitHub Actions však není trvalý; pro dlouhodobou archivaci ho pravidelně kopírovat na Google Disk do soukromé složky „ChatGPT – společná práce / Dům – Fulnek / Aplikace – Náš dům Fulnek“.

## 4. Jak obnovit data ze šifrovaného archivu

V počítači s Pythonem a knihovnou cryptography lze obnovit **poslední kompletní JSON pro import přímo do aplikace**:

```powershell
python -m pip install cryptography==51.0.1
$env:BACKUP_PASSPHRASE='zadej-sve-soukrome-heslo-alespon-20-znaku'
python scripts/cloud_backup.py latest --input cesta/k/souboru.ndfbackup --output Nas_dum_Fulnek_obnova.json
```

Soubor JSON importovat v aplikaci v části Zálohy. Všechny databázové záznamy do čitelného JSON:

```powershell
python scripts/cloud_backup.py restore --input cesta/k/souboru.ndfbackup --output cloud-export-obnoveny.json
```

Rozšifrovaný soubor obsahuje soukromá data; po použití jej bezpečně uložit mimo veřejný GitHub. Veřejný ZIP a SQL nejsou záloha uživatelských dat.

## 5. Co teprve ověřit

- Skutečné založení repozitáře a funkční GitHub Pages.
- Skutečné založení **nového** Supabase projektu, SQL tabulky, RLS a přihlášení.
- První reálnou cloudovou zálohu z aplikace, první úspěšný GitHub Actions běh, stažení a test obnovy.
- Chování PWA offline na konkrétním telefonu, aktualizace a místní notifikace. Automatická synchronizace více zařízení je další vývojová etapa.
