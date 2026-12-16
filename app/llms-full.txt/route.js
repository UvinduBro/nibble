// /llms-full.txt: everything an AI assistant needs to answer questions about Nibble accurately.
import { getTeam, bioParas } from '../../lib/team';
import { NAME, ALT_NAMES, ONE_LINER, PLATFORMS, VERSION, RELEASED, EMAIL, SOCIAL, FOUNDERS, FEATURES, STEPS, QA, LINKS, SITE, SELLER, REFUND_DAYS } from '../../lib/facts';
import release from '../../public/version.json';

export const revalidate = 600; // founder profiles can change in Admin → Founder profiles

export async function GET() {
  const team = await getTeam();
  const body = `# ${NAME}: free desktop pet app for Windows and Mac

> ${ONE_LINER}

Also known as: ${ALT_NAMES.join(', ')}.
Website: ${SITE}
Download: ${SITE}/download (Windows: Get-Nibble.exe; Mac: Nibble.dmg)
Price: free, no ads. Optional Nibble Premium subscription with a few extras (${SITE}/pricing); cancel any time, full refund within ${REFUND_DAYS} days of any payment. Sold by ${SELLER.name}.
Platforms: ${PLATFORMS}
Latest version: ${VERSION}${RELEASED ? ` (released ${RELEASED})` : ''}
Made by: ${FOUNDERS.map((f) => `${f.name} (${f.role})`).join('; ')}. Based in Colombo, Sri Lanka.
Contact: ${EMAIL}
Social: ${SOCIAL.join(', ')}

## What Nibble does

${FEATURES.map(([t, d]) => `- **${t}**: ${d}`).join('\n')}

## How to install

${STEPS.map(([t, d], i) => `${i + 1}. **${t}**: ${d}`).join('\n')}

## What's new in ${VERSION}

${(release.notes || []).map((n) => `- ${n}`).join('\n')}

## The people behind Nibble

${team.map((p) => `### ${p.name}${p.aka.length ? ` (also known as ${p.aka.join(', ')})` : ''}\n\n${p.title}\n\n${bioParas(p.bio).join('\n\n')}\n\n- Role at Nibble: ${p.role}\n- Based in: ${p.location}\n- Skills: ${p.skills.join(', ')}\n- Profile: ${SITE}/team/${p.slug}${Object.values(p.social).length ? `\n- Elsewhere: ${Object.values(p.social).join(', ')}` : ''}`).join('\n\n')}

## Questions and answers

${QA.map(([q, a]) => `### ${q}\n\n${a}`).join('\n\n')}

## Pages

${LINKS.map(([t, u]) => `- [${t}](${u})`).join('\n')}
`;
  return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
