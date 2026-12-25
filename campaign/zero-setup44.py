"""Create a local ZeroTier endpoint once, or emit only its public Android constants."""
import argparse
import hashlib
import ipaddress
import json
import os
from pathlib import Path
import re
import ssl
import subprocess

ROOT = Path(__file__).resolve().parents[1]
HERE = ROOT / 'private' / 'zerotier44'
CONFIG = HERE / 'endpoint.json'
CERT = HERE / 'server.crt'
KEY = HERE / 'server.key'


def initialize(interface):
    if not re.fullmatch('zt[a-z0-9]{1,13}', interface):
        raise SystemExit('Select a ZeroTier interface.')
    links = json.loads(subprocess.check_output(
        ['/usr/bin/ip', '-j', '-4', 'addr', 'show', 'dev', interface]))
    addrs = [r for link in links for r in link['addr_info'] if r['scope'] == 'global']
    if len(addrs) != 1:
        raise SystemExit('One managed IPv4 address is required.')
    addr = ipaddress.IPv4Interface(f"{addrs[0]['local']}/{addrs[0]['prefixlen']}")
    if not addr.ip.is_private or addr.ip.is_loopback or addr.network.prefixlen < 8:
        raise SystemExit('Use a private ZeroTier subnet.')
    config = dict(address=str(addr.ip), netmask=str(addr.netmask), interface=interface, port=38744)
    if CONFIG.exists() and json.loads(CONFIG.read_text()) != config:
        raise SystemExit('Endpoint changed. Review desktop and phone settings before rebuilding.')
    if not KEY.exists() and not CERT.exists() and not CONFIG.exists():
        subprocess.run(['/usr/bin/openssl', 'req', '-x509', '-newkey', 'ec',
                        '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-sha256',
                        '-keyout', KEY, '-out', CERT, '-days', '3650', '-subj', '/CN=ANDND',
                        '-addext', 'subjectAltName=IP:' + str(addr.ip),
                        '-addext', 'extendedKeyUsage=serverAuth',
                        '-addext', 'basicConstraints=critical,CA:FALSE'], check=True)
    if not CERT.is_file() or not KEY.is_file():
        raise SystemExit('Restore the existing desktop certificate and key.')
    if not CONFIG.exists():
        with CONFIG.open('x') as out:
            json.dump(config, out)
    print('Desktop endpoint ready.')


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--init', metavar='INTERFACE')
    mode.add_argument('--phone', metavar='IP')
    mode.add_argument('--java', type=Path)
    args = parser.parse_args()
    if args.init:
        HERE.mkdir(mode=0o700, exist_ok=True)
    if HERE.is_symlink() or HERE.stat().st_uid != os.getuid() or HERE.stat().st_mode & 0o077:
        raise SystemExit('Setup requires a private directory.')
    if args.init:
        initialize(args.init)
        return
    config = json.loads(CONFIG.read_text())
    address = ipaddress.IPv4Address(config['address'])
    port = int(config['port'])
    if args.phone:
        network = ipaddress.IPv4Network((str(address), config['netmask']), strict=False)
        phone = ipaddress.IPv4Interface(args.phone).ip
        if phone not in network or phone in (address, network.network_address, network.broadcast_address):
            raise SystemExit('Check the managed phone address.')
        if (HERE / 'client.sha256').exists():
            raise SystemExit('A phone is already enrolled.')
        with (HERE / 'phone.ip').open('x') as out:
            out.write(str(phone))
        print('One phone address approved for initial connection.')
        return
    pin = hashlib.sha256(ssl.PEM_cert_to_DER_cert(CERT.read_text())).hexdigest()
    args.java.write_text(f'''package io.joey.briarwick;
final class ZeroTarget {{
    static final String ADDRESS = "{address}";
    static final int PORT = {port};
    static final String PIN = "{pin}";
}}
''')


if __name__ == '__main__':
    main()
