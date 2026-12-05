# Náš dům Fulnek 1.0

První samostatná PWA. Obsahuje evidenci elektroměru (jednotarif), vodoměru, plynoměru, ceny s platností od data, zálohy, grafy denní spotřeby, ceny a nákladů, kalendář revizí a samostatný původní deník kotle. U plynu je evidence fakturačního plynoměru v m³ oddělena od diagnostiky kotle v kWh. Soukromá data nejsou v tomto ZIPu.

## Nasazení
Vytvořte nový repozitář `nas-dum-fulnek` (Public pro bezplatné GitHub Pages). Nahrajte rozbalené soubory do `main`, Settings → Pages → Deploy from a branch → main / (root). Otevřete URL Pages na mobilu a potvrďte instalaci. Nové verze service worker načítá při otevření; změny se projeví po opětovném otevření/obnovení. Zvyšte verzi CACHE v sw.js při vydání. Nezveřejňujte osobní údaje, JSON, účty ani faktury.

## Soukromá data
V hlavní aplikaci → Zálohy importujte samostatný soukromý JSON. Původní soukromý import obsahuje doloženou sazbu; další sazby doplňte podle smlouvy. Elektřina a voda jsou prázdné. Připomínky v aplikaci se ukazují při otevření; .ics soubory importujte do kalendáře telefonu. Push na pozadí není implementován. Revizní termíny zadávejte dle protokolu, nikoli odhadem aplikace.

## Cloud
Cloud není aktivován. V samostatném Supabase projektu (nikoli školní databáze) spusťte cloud-setup.sql; pokud chcete i samostatné cloudové verze v modulu kotle, spusťte rovněž kotel/cloud-setup.sql. V Authentication vytvořte soukromý účet, zakažte veřejnou registraci, ověřte RLS. V hlavní aplikaci → Zálohy připojte Project URL, publishable key a přihlaste se. Při změnách a při návratu z kotle se odesílá snapshot celého domu; při návratu online se odesílá čekající záloha. Obnova je ruční, nikoliv živé slučování dat mezi zařízeními. Místní historie není náhradou nezávislé zálohy. Záloha na Google Disk z aplikace není implementována.

## Výpočty
Odhad za 30 dní vychází z posledního intervalu, nikoli z předpovědi počasí. Cena se počítá podle data platnosti, při změně sazby uvnitř intervalu se spotřeba dělí rovnoměrně podle času. Graf spotřeby vyjadřuje průměr za den daného intervalu. Elektřina zatím jediný registr, dvoutarifní měření bude třeba doplnit. Zálohy se evidují jako nastavená měsíční částka, nikoli jako potvrzené skutečné úhrady. V modulu kotle zůstává původní orientační rozpočet.
