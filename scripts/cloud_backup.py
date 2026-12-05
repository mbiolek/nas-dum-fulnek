#!/usr/bin/env python3
"""Náš dům Fulnek: šifrovaný export snapshotů Supabase a obnova JSON.

Vhodné pro GitHub Actions: žádný nešifrovaný export se nezapisuje na disk.
Použití: backup | restore | latest | selftest.
"""
import argparse
import datetime as dt
import gzip
import json
import os
import pathlib
import secrets
import sys
import urllib.error
import urllib.parse
import urllib.request
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.scrypt import Scrypt

MAGIC = b'NDFENCB1'
TABLES = ('house_backups', 'heating_backups')
PAGE = 500


def kdf(password: str, salt: bytes) -> bytes:
    if len(password) < 20:
        raise ValueError('Heslo zálohy musí mít alespoň 20 znaků.')
    return Scrypt(salt=salt, length=32, n=2**15, r=8, p=1).derive(password.encode('utf-8'))


def encrypt(payload: bytes, password: str) -> bytes:
    salt, nonce = secrets.token_bytes(16), secrets.token_bytes(12)
    ciphertext = AESGCM(kdf(password, salt)).encrypt(nonce, gzip.compress(payload), MAGIC)
    return MAGIC + salt + nonce + ciphertext


def decrypt(blob: bytes, password: str) -> bytes:
    if len(blob) < len(MAGIC) + 16 + 12 + 16 or not blob.startswith(MAGIC):
        raise ValueError('Soubor není záloha Náš dům Fulnek nebo je poškozený.')
    salt, nonce = blob[len(MAGIC):len(MAGIC)+16], blob[len(MAGIC)+16:len(MAGIC)+28]
    return gzip.decompress(AESGCM(kdf(password, salt)).decrypt(nonce, blob[len(MAGIC)+28:], MAGIC))


def private_output(path: pathlib.Path, blob: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL
    fd = os.open(path, flags, 0o600)
    try:
        with os.fdopen(fd, 'wb') as out:
            out.write(blob)
    except BaseException:
        path.unlink(missing_ok=True)
        raise


def api_rows(url: str, key: str, table: str):
    result = []
    offset = 0
    endpoint = url.rstrip('/') + '/rest/v1/' + table + '?select=*&order=created_at.asc'
    while True:
        headers = {'apikey': key, 'Accept': 'application/json', 'Range-Unit': 'items', 'Range': f'{offset}-{offset+PAGE-1}'}
        # Nové sb_secret_ klíče NEJSOU JWT; v hlavičce Authorization by selhaly.
        if not key.startswith('sb_secret_'):
            headers['Authorization'] = 'Bearer ' + key
        req = urllib.request.Request(endpoint, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                rows = json.load(resp)
        except urllib.error.HTTPError as ex:
            raise RuntimeError(f'Chyba Supabase při čtení {table}: HTTP {ex.code}') from None
        if not isinstance(rows, list):
            raise RuntimeError('Supabase nevrátil seznam záznamů.')
        result.extend(rows)
        if len(rows) < PAGE:
            break
        offset += PAGE
    return result


def main():
    parser = argparse.ArgumentParser(description='Šifrované zálohování Náš dům Fulnek')
    parser.add_argument('mode', choices=['backup', 'restore', 'latest', 'selftest'])
    parser.add_argument('--input', help='Vstupní .ndfbackup soubor')
    parser.add_argument('--output', help='Výstupní soubor')
    args = parser.parse_args()
    if args.mode == 'selftest':
        obj = '{"test":true,"cesky":"Příliš žluťoučký kůň"}'.encode('utf-8')
        pw = 'testovaci-tajne-heslo-pro-zalohy-123456'
        assert decrypt(encrypt(obj, pw), pw) == obj
        try:
            decrypt(encrypt(obj, pw), pw + 'jine')
        except Exception:
            pass
        else:
            raise AssertionError('Zlé heslo nesmí rozšifrovat zálohu')
        print('Šifrování a ověření integrity: OK')
        return
    password = os.environ.get('BACKUP_PASSPHRASE', '')
    if len(password) < 20:
        parser.error('Nastav BACKUP_PASSPHRASE (alespoň 20 znaků).')
    if args.mode == 'backup':
        url = os.environ.get('SUPABASE_URL', '').rstrip('/')
        key = os.environ.get('SUPABASE_BACKUP_KEY', '')
        parsed = urllib.parse.urlparse(url)
        if parsed.scheme != 'https' or not parsed.hostname or not parsed.hostname.endswith('.supabase.co') or parsed.path or parsed.query or parsed.fragment:
            parser.error('SUPABASE_URL musí být URL projektu https://<ref>.supabase.co')
        if not key:
            parser.error('Chybí SUPABASE_BACKUP_KEY (tajný serverový klíč).')
        tables = {name: api_rows(url, key, name) for name in TABLES}
        export = {'format': 'nas-dum-fulnek-cloud-export', 'schema': 1,
                  'exported_at': dt.datetime.now(dt.timezone.utc).isoformat(),
                  'source_project': parsed.hostname, 'tables': tables}
        raw = json.dumps(export, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        target = pathlib.Path(args.output or f'zalohy/nas-dum-{dt.datetime.now(dt.timezone.utc):%Y%m%d-%H%M%S}.ndfbackup')
        private_output(target, encrypt(raw, password))
        print(f'Zašifrovaná záloha vytvořena: {target.name}; '+', '.join(f'{name}: {len(rows)}' for name,rows in tables.items()))
    else:
        if not args.input:
            parser.error('Pro restore/latest je potřeba --input.')
        obj = json.loads(decrypt(pathlib.Path(args.input).read_bytes(), password))
        if obj.get('format') != 'nas-dum-fulnek-cloud-export' or obj.get('schema') != 1 or not isinstance(obj.get('tables'), dict):
            raise ValueError('Neznámý formát obsahu zálohy.')
        if args.mode == 'restore':
            payload = obj
            default = 'cloud-export-obnoveny.json'
        else:
            rows = obj['tables'].get('house_backups', [])
            if not rows:
                raise ValueError('V záloze nejsou žádné snapshoty domu.')
            latest = max(rows, key=lambda x: (x.get('created_at') or '', x.get('id') or ''))
            payload = latest['payload']
            if not isinstance(payload, dict) or payload.get('schema') != 1 or 'house' not in payload:
                raise ValueError('Poslední snapshot nemá formát pro import do aplikace.')
            default = 'Nas_dum_Fulnek_obnova.json'
        out = pathlib.Path(args.output or default)
        private_output(out, json.dumps(payload, ensure_ascii=False, indent=2).encode('utf-8'))
        print(f'Obnova připravena do: {out} (citlivý soubor; nepatří na GitHub).')


if __name__ == '__main__':
    try:
        main()
    except Exception as exc:
        print('Zálohování/obnova selhala: ' + str(exc), file=sys.stderr)
        sys.exit(1)
