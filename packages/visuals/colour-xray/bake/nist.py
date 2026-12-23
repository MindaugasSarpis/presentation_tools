# colour-xray's attenuation data: NIST's X-Ray Mass Attenuation Coefficients (J. H. Hubbell and S. M. Seltzer, NIST
# Standard Reference Database 126, Tables 3 and 4), the rows from 10 to 150 keV of the pages below, as data/nist-xcom.csv.
# The pages are saved by hand (a public-domain US Government work; sha256 of each as read on 23 Dec 2026 below):
#   python3 -I bake/nist.py <folder with the saved pages> data/nist-xcom.csv
# NIST marks an absorption edge by a row whose first cell names the shell (K, L1, ...): that row is just above the
# edge; the row before it, at the same energy, is just below it.
import hashlib, html, re, sys

BASE = 'https://physics.nist.gov/PhysRefData/XrayMassCoef/'
PAGES = {  # name: (file, path, sha256 of the page as saved)
    'soft_tissue_icru44': ('tissue.html', 'ComTab/tissue.html', '160d60cfa1ac06f8d8f21739aececf6078ab1692b798fdcce335d22cdaa10913'),
    'bone_cortical_icru44': ('bone.html', 'ComTab/bone.html', '9e96a82b39fd6718ff3318b0af8a85f2d33fb897e28861e3eb2cad991b6ad445'),
    'adipose_icru44': ('adipose.html', 'ComTab/adipose.html', '2c623f349fd3b3b41a20d56ab1ce88fc493c8b9789ecd69fea335610a87d945b'),
    'water': ('water.html', 'ComTab/water.html', '602683b92c0120700e7a2a8c19d8c70325dc76e54afbcb871574db6a4387444c'),
    'calcium': ('z20.html', 'ElemTab/z20.html', '5d560967676333a9c1ba1e4b7176ad36eb3944e39db00d3b08f4ddb600dafa81'),
    'iodine': ('z53.html', 'ElemTab/z53.html', 'b04afb27836e29c796155589662700610bde5b5cf1637048c637624d345e5a15'),
    'gadolinium': ('z64.html', 'ElemTab/z64.html', '614c39cd6ea726ff391f827bfe89bdc7d0da2a3d076454fb5a97a75ccc43de87'),
    'aluminium': ('z13.html', 'ElemTab/z13.html', '156e141a0ed8f9eebb3616d8c820188006e7165f6f8b468916177e03e9db255c'),
}
NUM = re.compile(r'^\d\.\d+E[-+]\d+$')
SHELL = re.compile(r'^(K|L[123]|M[1-5])$')

def rows(text):
    """(shell or '', energy in keV, mu/rho, mu_en/rho) of the page's table, once (the page prints it twice)."""
    t = re.sub(r'(?s)<(script|style).*?</\1>', '', text)
    toks = html.unescape(re.sub(r'<[^>]+>', ' ', t)).split()
    out, i = [], 0
    while i < len(toks) - 2:
        lab, j = '', i
        if SHELL.match(toks[i]):
            lab, j = toks[i], i + 1
            if j < len(toks) and toks[j].isdigit(): j += 1
        if j + 2 < len(toks) and NUM.match(toks[j]) and NUM.match(toks[j + 1]) and NUM.match(toks[j + 2]):
            e = float(toks[j]) * 1000
            if out and e < out[-1][1]: break          # the second copy begins
            out.append((lab, e, float(toks[j + 1]), float(toks[j + 2]))); i = j + 3
        else:
            i += 1
    return out

def main(folder, dest):
    lines = ['# NIST X-Ray Mass Attenuation Coefficients (J. H. Hubbell and S. M. Seltzer, NIST Standard Reference Database 126),',
             '# Tables 3 and 4, read 23 Dec 2026; rows from 10 to 150 keV as tabulated (MeV written as keV). mu/rho and mu_en/rho in cm2/g.',
             '# edge: the shell NIST names at an absorption edge; that row is just above the edge, the row before it (same energy) just below.',
             '# Made by bake/nist.py from the saved pages; their sha256 are in that script.',
             'material,energy_keV,edge,mu_rho,mu_en_rho,url']
    for name, (f, path, sha) in PAGES.items():
        b = open(f'{folder}/{f}', 'rb').read()
        got = hashlib.sha256(b).hexdigest()
        if got != sha: sys.exit(f'{f}: sha256 {got}, expected {sha}')
        for lab, e, m, me in rows(b.decode('latin-1')):
            if 9.999 <= e <= 150.001: lines.append(f'{name},{e:.4f},{lab},{m!r},{me!r},{BASE}{path}')
    open(dest, 'w').write('\n'.join(lines) + '\n')

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
