import * as fs from 'node:fs';
import * as path from 'node:path';

export interface LineBankData {
  pools: Record<string, string[]>;
  metadata: {
    tier: string;
    parsedAt: string;
    sourceFile: string;
    poolCount: number;
    totalLines: number;
  };
}

export function parseLineBank(markdownContent: string, sourcePath = 'docs/x-line-bank.md'): LineBankData {
  const lines = markdownContent.split(/\r?\n/);
  const pools: Record<string, string[]> = {};

  let currentSection = '';
  let currentSub = '';
  let inFatigueSection = false;
  let currentFatigueTier = '';

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    // Check main sections (## or ###)
    if (trimmed.startsWith('## Teasing fatigue tiers')) {
      inFatigueSection = true;
      currentSection = 'fatigue';
      currentSub = '';
      continue;
    } else if (trimmed.startsWith('## ') && !trimmed.startsWith('## Teasing fatigue tiers')) {
      inFatigueSection = false;
    }

    if (inFatigueSection) {
      if (trimmed.startsWith('### ')) {
        const title = trimmed.replace(/^###\s+/, '').trim().toLowerCase();
        if (title.includes('tired')) {
          currentFatigueTier = 'tired';
        } else if (title.includes('exhausted')) {
          currentFatigueTier = 'exhausted';
        } else if (title.includes('done')) {
          currentFatigueTier = 'done';
        } else if (title.includes('recovery')) {
          currentFatigueTier = 'recovery';
        }
        currentSub = '';
        continue;
      }

      if (trimmed.startsWith('**') && trimmed.endsWith('**')) {
        const sub = trimmed.replace(/\*\*/g, '').trim().toLowerCase();
        if (sub.includes('poke')) {
          currentSub = 'poke';
        } else if (sub.includes('flip')) {
          currentSub = 'toggle';
        } else if (sub.includes('shutdown')) {
          currentSub = 'shutdown';
        }
        continue;
      }

      if (trimmed.startsWith('- ')) {
        const lineText = trimmed.replace(/^-\s+/, '').trim();
        if (!lineText) continue;

        let poolKey = '';
        if (currentFatigueTier === 'recovery') {
          poolKey = 'fatigue_recovery';
        } else if (currentFatigueTier && currentSub) {
          poolKey = `fatigue_${currentFatigueTier}_${currentSub}`;
        }

        if (poolKey) {
          if (!pools[poolKey]) pools[poolKey] = [];
          pools[poolKey].push(lineText);
        }
        continue;
      }
    } else {
      // Normal sections
      if (trimmed.startsWith('### ')) {
        const header = trimmed.replace(/^###\s+/, '').trim();
        const idMatch = header.match(/^([A-Z][0-9]+)/);
        if (idMatch) {
          currentSection = idMatch[1]; // e.g. "A1", "D1", "B1"
        } else {
          currentSection = header.split('.')[0].trim().replace(/\s+/g, '_');
        }
        currentSub = '';
        continue;
      }

      if (trimmed.startsWith('**') && trimmed.endsWith('**')) {
        const subHeader = trimmed.replace(/\*\*/g, '').trim().toLowerCase();
        if (subHeader.includes('1 to 2') || subHeader.includes('flat')) {
          currentSub = 'taps_1_2';
        } else if (subHeader.includes('3 to 5') || subHeader.includes('irritated')) {
          currentSub = 'taps_3_5';
        } else if (subHeader.includes('6 to 9') || subHeader.includes('annoyed')) {
          currentSub = 'taps_6_9';
        } else if (subHeader.includes('10 and up') || subHeader.includes('angry')) {
          currentSub = 'taps_10_up';
        } else if (subHeader.includes('tier 1') || subHeader.includes('3 flips')) {
          currentSub = 'tier_1';
        } else if (subHeader.includes('tier 2') || subHeader.includes('5 flips')) {
          currentSub = 'tier_2';
        } else if (subHeader.includes('lock') || subHeader.includes('6 flips')) {
          currentSub = 'lock';
        } else if (subHeader.startsWith('beat 3') || subHeader.includes('beat 3')) {
          currentSub = 'beat_3';
        } else if (subHeader.startsWith('beat 2') || subHeader.includes('beat 2')) {
          currentSub = 'beat_2';
        } else if (subHeader.startsWith('beat 1') || subHeader.includes('beat 1')) {
          currentSub = 'beat_1';
        } else {
          currentSub = subHeader.replace(/[^a-z0-9_]/g, '_');
        }
        continue;
      }

      if (trimmed.startsWith('- ')) {
        const lineText = trimmed.replace(/^-\s+/, '').trim();
        if (!lineText) continue;

        let poolKey = currentSection;
        if (currentSub) {
          poolKey = `${currentSection}_${currentSub}`;
        }

        if (poolKey) {
          if (!pools[poolKey]) pools[poolKey] = [];
          pools[poolKey].push(lineText);
        }
      }
    }
  }

  let totalLines = 0;
  for (const k of Object.keys(pools)) {
    totalLines += pools[k].length;
  }

  return {
    pools,
    metadata: {
      tier: 'sus',
      parsedAt: new Date().toISOString(),
      sourceFile: sourcePath,
      poolCount: Object.keys(pools).length,
      totalLines
    }
  };
}

// CLI execution
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('parse-line-bank.ts')) {
  const repoRoot = path.resolve(process.cwd(), '../..');
  const sourceFile = path.resolve(repoRoot, 'docs/x-line-bank.md');
  const mdContent = fs.readFileSync(sourceFile, 'utf-8');

  const parsed = parseLineBank(mdContent, 'docs/x-line-bank.md');

  const outDirSrc = path.resolve(process.cwd(), 'src/content');
  if (!fs.existsSync(outDirSrc)) {
    fs.mkdirSync(outDirSrc, { recursive: true });
  }
  const outFileSrc = path.resolve(outDirSrc, 'lines.sus.json');
  fs.writeFileSync(outFileSrc, JSON.stringify(parsed, null, 2), 'utf-8');
  console.log(`Wrote ${parsed.metadata.totalLines} lines across ${parsed.metadata.poolCount} pools to ${outFileSrc}`);

  // Also write to repo root content/lines.sus.json
  const outDirRoot = path.resolve(repoRoot, 'content');
  if (!fs.existsSync(outDirRoot)) {
    fs.mkdirSync(outDirRoot, { recursive: true });
  }
  const outFileRoot = path.resolve(outDirRoot, 'lines.sus.json');
  fs.writeFileSync(outFileRoot, JSON.stringify(parsed, null, 2), 'utf-8');
  console.log(`Also mirrored to ${outFileRoot}`);
}
