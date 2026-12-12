import {readFileSync, existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {MASCOT_CLIPS} from './mascot3d.component';

describe('Tiger asset contract', () => {
  it('ships each named animation and matching fallback through the standard assets directory', () => {
    const model = readFileSync(resolve(process.cwd(), 'src/assets/images/tiger.glb'));
    expect(model.toString('ascii', 0, 4)).toBe('glTF');
    expect(model.readUInt32LE(4)).toBe(2);
    expect(model.readUInt32LE(8)).toBe(model.length);
    expect(model.toString('ascii', 16, 20)).toBe('JSON');
    const document = JSON.parse(model.toString('utf8', 20, 20 + model.readUInt32LE(12)));
    expect(document.animations.map((clip: {name: string}) => clip.name).sort())
      .toEqual(Object.values(MASCOT_CLIPS).sort());
    for (const clip of Object.keys(MASCOT_CLIPS)) {
      const pose = clip === 'wave' ? 'welcome' : clip === 'celebrate' ? 'victory' : clip;
      expect(existsSync(resolve(process.cwd(), `src/assets/images/tiger-${pose}.webp`))).toBe(true);
    }
    const angular = JSON.parse(readFileSync(resolve(process.cwd(), 'angular.json'), 'utf8'));
    expect(angular.projects.hangeoreum.architect.build.options.assets)
      .toContainEqual({glob: '**/*', input: 'src/assets/', output: '/assets/'});
    expect(JSON.stringify(angular)).not.toContain('zanmang-loopy');
  });
});
