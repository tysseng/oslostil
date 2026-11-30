"""Run from the repo root: python3 replace.py <block.py> — swaps the vintage block in tools/vehicles/pixel_subways.py."""
import sys
p = 'tools/vehicles/pixel_subways.py'
s = open(p, encoding='utf-8').read()
blk = open(sys.argv[1], encoding='utf-8').read().strip('\n')
m = s.index('# Vintage subway (`subway-vintage`)')
a = s.rindex('\n# =====', 0, m) + 1
b = s.index("\n\n\nif __name__ == '__main__':")
s = s[:a] + blk + s[b:]
open(p, 'w', encoding='utf-8').write(s)
print('replaced block', a, b)
