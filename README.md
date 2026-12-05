# Náš dům Fulnek — verze 1.0.1 + připravené cloudové nasazení

PWA pro správu rodinného domu ve Fulneku: **elektřina, voda, plyn, ceny a jejich historie, zálohy, odečty, grafy, revize/servis a samostatný deník kotle**.

**Verze 1.0.1:** původní funkce 1.0, soukromé sazby a modelové údaje odstraněny z veřejného kódu. Tato distribuce navíc obsahuje SQL schéma a připravený GitHub Actions workflow pro **denní šifrované zálohy** snapshotů databáze Supabase. Původní informace jsou v `dokumentace/README_puvodni_1_0.md`. Úplný návod: [`dokumentace/POSTUP_NASAZENI.md`](dokumentace/POSTUP_NASAZENI.md).

**Soukromá data se nezveřejňují:** do repozitáře nepatří `Nas_dum_Fulnek_soukroma_zaloha.json`, osobní dokumenty, přihlašovací údaje ani faktury. Soukromá záloha je uložená odděleně na Google Disku; do aplikace se importuje až z vlastního zařízení.

Stav: připraveno k založení GitHub repozitáře a nového Supabase projektu; **cloud, GitHub Pages ani automatické zálohy ještě nejsou spuštěny**.
