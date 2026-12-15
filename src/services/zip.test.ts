import { describe, it, expect } from 'vitest';
import { ZipBuilder } from './zip';

describe('ZipBuilder', () => {
  it('should create a zip blob with correct files and signatures', async () => {
    const builder = new ZipBuilder();
    builder.addFile('page-001.jpg', new Uint8Array([1, 2, 3]));
    builder.addFile('page-002.jpg', new Uint8Array([4, 5, 6]));

    const blob = await builder.build();
    const buffer = await blob.arrayBuffer();
    const data = new Uint8Array(buffer);

    // Check for ZIP signatures
    expect(data[0]).toBe(0x50);
    expect(data[1]).toBe(0x4b);

    // Check for filenames in the data
    const text = new TextDecoder().decode(data);
    expect(text).toContain('page-001.jpg');
    expect(text).toContain('page-002.jpg');

    // Check for end of central directory signature
    const eocdOffset = data.length - 22;
    expect(data[eocdOffset]).toBe(0x50);
    expect(data[eocdOffset + 1]).toBe(0x4b);
    expect(data[eocdOffset + 2]).toBe(0x05);
    expect(data[eocdOffset + 3]).toBe(0x06);

    // Find the data sequence [1, 2, 3]
    let found = false;
    for (let i = 0; i < data.length - 2; i++) {
      if (data[i] === 1 && data[i + 1] === 2 && data[i + 2] === 3) {
        found = true;
        break;
      }
    }
    expect(found).toBe(true);
  });
});
