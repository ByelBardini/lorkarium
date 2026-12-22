import { PLAN_LIMITS, USER_PLANS } from '@lorkarium/contracts';
import { describe, expect, it } from 'vitest';
import { PlanLimitError } from '../../../src/modules/plans/plans.error';
import {
  animationFor,
  dedicatedEndpointOf,
  frameFor,
  isMasterOnlyAssetPurpose,
  isProtectedAssetPurpose,
  isSpectatorAssetPurpose,
  maxBytesFor,
  opaqueAsWebpFor,
  outlineFor,
  requireCampaignArtFor,
  resizeFor,
  requireSize,
  requireWoff2,
} from '../../../src/modules/assets/asset-upload.bo';
import { AssetTooLargeError, InvalidCropError } from '../../../src/modules/assets/assets.error';

const MIB = 1024 * 1024;
const LIMIT = 20 * MIB;
const SIDES = {
  document_image: 4096,
  sheet_image: 4096,
  sheet_template_asset: 4096,
  library_image: 4096,
  library_map: 8192,
  background: 4096,
  token: 1024,
  cover: 1600,
  campaign_photo: 512,
  campaign_banner: 1800,
  condition: 256,
  aura: 512,
  chat_image: 2048,
  round_cycle_phase: 512,
  die_face: 128,
  portal: 512,
};
const CROP = { x: 10, y: 0, w: 50, h: 100 } as const;
const FRAMES = {
  campaign_photo: { width: 1, height: 1 },
  cover: { width: 2, height: 1 },
  campaign_banner: { width: 3, height: 1 },
};
const ANIMATION = { maxFrames: 120, maxDecodedPixels: 16_000_000 };

describe('resizeFor', () => {
  it.each([
    ['condition', 256],
    ['token', 1024],
    ['background', 4096],
    ['library_image', 4096],
    ['library_map', 8192],
    ['document_image', 4096],
    ['sheet_image', 4096],
    ['sheet_template_asset', 4096],
    ['cover', 1600],
    ['campaign_photo', 512],
    ['campaign_banner', 1800],
    ['aura', 512],
    ['chat_image', 2048],
    ['round_cycle_phase', 512],
    ['die_face', 128],
    ['portal', 512],
  ] as const)('a %s image is kept up to %i px', (purpose, maxSide) => {
    expect(resizeFor(purpose, SIDES)).toEqual({ maxSide });
  });
});

describe('frameFor', () => {
  it('a campaign banner is cut 3:1 inside the picked rectangle', () => {
    expect(frameFor('campaign_banner', CROP, FRAMES)).toEqual({
      aspect: { width: 3, height: 1 },
      crop: CROP,
    });
  });

  it('a campaign photo is cut 1:1 inside the picked rectangle', () => {
    expect(frameFor('campaign_photo', CROP, FRAMES)).toEqual({
      aspect: { width: 1, height: 1 },
      crop: CROP,
    });
  });

  it('a cover with no rectangle is cut 2:1 at the centre', () => {
    expect(frameFor('cover', null, FRAMES)).toEqual({
      aspect: { width: 2, height: 1 },
      crop: null,
    });
  });

  it('a campaign photo with no rectangle (a link) is cut 1:1 at the centre', () => {
    expect(frameFor('campaign_photo', null, FRAMES)).toEqual({
      aspect: { width: 1, height: 1 },
      crop: null,
    });
  });

  it('a round cycle phase is cut 1:1 at the centre, like a condition', () => {
    expect(frameFor('round_cycle_phase', null, FRAMES)).toEqual({
      aspect: { width: 1, height: 1 },
      crop: null,
    });
  });

  it('a die face is cut 1:1 at the centre: a square texture on the die', () => {
    expect(frameFor('die_face', null, FRAMES)).toEqual({
      aspect: { width: 1, height: 1 },
      crop: null,
    });
  });

  it('a condition is cut 1:1 at the centre', () => {
    expect(frameFor('condition', null, FRAMES)).toEqual({
      aspect: { width: 1, height: 1 },
      crop: null,
    });
  });

  it('a rectangle for a token is refused citing the purpose and the framed ones', () => {
    expect(() => frameFor('token', CROP, FRAMES)).toThrow(InvalidCropError);
    expect(() => frameFor('token', CROP, FRAMES)).toThrow(
      'crop 10,0,50,100 sent for purpose token; expected campaign_photo, cover or campaign_banner',
    );
  });

  it('a rectangle for a condition is refused: its square is always the centre', () => {
    expect(() => frameFor('condition', CROP, FRAMES)).toThrow(InvalidCropError);
  });

  it.each(['token', 'background', 'aura', 'library_map', 'portal'] as const)(
    'a %s with no rectangle keeps its own shape',
    (purpose) => {
      expect(frameFor(purpose, null, FRAMES)).toBeNull();
    },
  );
});

describe('animationFor', () => {
  it.each(['aura', 'sheet_image'] as const)(
    'a %s image may stay animated within 120 frames and 16 MP decoded',
    (purpose) => {
      expect(animationFor(purpose, ANIMATION, false)).toEqual({
        maxFrames: 120,
        maxDecodedPixels: 16_000_000,
      });
    },
  );

  it.each(['campaign_photo', 'cover', 'campaign_banner', 'round_cycle_phase'] as const)(
    'a %s animates within the same budget on a Lenda owner (animatedCampaignArt)',
    (purpose) => {
      const animates = PLAN_LIMITS.lenda.animatedCampaignArt;

      expect(animationFor(purpose, ANIMATION, animates)).toEqual(ANIMATION);
    },
  );

  it.each(['campaign_photo', 'cover', 'campaign_banner', 'round_cycle_phase'] as const)(
    'a %s stays still (no budget) on an owner without animatedCampaignArt',
    (purpose) => {
      expect(animationFor(purpose, ANIMATION, false)).toBeNull();
    },
  );

  it.each(['cover', 'campaign_banner'] as const)(
    'a %s on a Narrador owner is accepted but kept still: campaignArt without animation',
    (purpose) => {
      const narrador = PLAN_LIMITS.narrador;

      expect(() => requireCampaignArtFor(purpose, narrador)).not.toThrow();
      expect(animationFor(purpose, ANIMATION, narrador.animatedCampaignArt)).toBeNull();
    },
  );

  it.each(USER_PLANS.flatMap((plan) => [['aura', plan] as const, ['sheet_image', plan] as const]))(
    'a %s animates on a %s owner',
    (purpose, plan) => {
      const animates = PLAN_LIMITS[plan].animatedCampaignArt;

      expect(animationFor(purpose, ANIMATION, animates)).toEqual(ANIMATION);
    },
  );

  it.each(['token', 'background', 'condition', 'library_image', 'die_face', 'portal'] as const)(
    'a %s image never animates, whatever the plan',
    (purpose) => {
      expect(animationFor(purpose, ANIMATION, true)).toBeNull();
    },
  );
});

describe('outlineFor', () => {
  it('a token image gets its silhouette traced', () => {
    expect(outlineFor('token')).toBe(true);
  });

  it.each([
    'background',
    'cover',
    'condition',
    'aura',
    'library_image',
    'document_image',
    'sheet_image',
    'library_map',
  ] as const)('a %s image is not traced', (purpose) => {
    expect(outlineFor(purpose)).toBe(false);
  });
});

describe('opaqueAsWebpFor', () => {
  it.each(['background', 'library_image', 'library_map'] as const)(
    'an opaque %s image is kept as WebP',
    (purpose) => {
      expect(opaqueAsWebpFor(purpose)).toBe(true);
    },
  );

  it.each([
    'token',
    'cover',
    'condition',
    'aura',
    'document_image',
    'sheet_image',
    'sheet_template_asset',
  ] as const)('a %s image keeps its own format', (purpose) => {
    expect(opaqueAsWebpFor(purpose)).toBe(false);
  });
});

describe('isProtectedAssetPurpose', () => {
  it.each([
    'library_image',
    'document_image',
    'sheet_image',
    'sheet_template_asset',
    'library_map',
  ] as const)('a %s is read only through its policy', (purpose) => {
    expect(isProtectedAssetPurpose(purpose)).toBe(true);
  });

  it.each(['background', 'token', 'cover', 'condition', 'aura', 'portal'] as const)(
    'a %s is read by any member of the campaign',
    (purpose) => {
      expect(isProtectedAssetPurpose(purpose)).toBe(false);
    },
  );
});

describe('isMasterOnlyAssetPurpose', () => {
  it.each(['library_image', 'library_map', 'sheet_template_asset', 'portal'] as const)(
    'a %s is sent by the master',
    (purpose) => {
      expect(isMasterOnlyAssetPurpose(purpose)).toBe(true);
    },
  );

  it.each([
    'background',
    'token',
    'cover',
    'condition',
    'aura',
    'document_image',
    'sheet_image',
  ] as const)('a %s is not reserved to the master', (purpose) => {
    expect(isMasterOnlyAssetPurpose(purpose)).toBe(false);
  });
});

describe('dedicatedEndpointOf', () => {
  it.each([
    ['document_image', 'the document image endpoint'],
    ['sheet_image', 'the sheet image endpoint'],
    ['sheet_template_asset', 'the sheet template asset endpoint'],
  ] as const)('a %s is sent only through %s', (purpose, endpoint) => {
    expect(dedicatedEndpointOf(purpose)).toBe(endpoint);
  });

  it.each([
    'background',
    'token',
    'cover',
    'condition',
    'aura',
    'library_image',
    'library_map',
  ] as const)('a %s goes through the generic asset routes', (purpose) => {
    expect(dedicatedEndpointOf(purpose)).toBeNull();
  });
});

describe('requireSize', () => {
  it('a file of exactly 20 MiB passes', () => {
    expect(() => requireSize(20 * MIB, LIMIT)).not.toThrow();
  });

  it('a file one byte above 20 MiB is refused citing its size and the limit', () => {
    const refuse = () => requireSize(20 * MIB + 1, LIMIT);

    expect(refuse).toThrow(AssetTooLargeError);
    expect(refuse).toThrow(`${20 * MIB + 1} bytes; expected at most ${20 * MIB}`);
  });
});

describe('requireWoff2', () => {
  it('a file that starts with wOF2 passes', () =>
    expect(() => requireWoff2(new Uint8Array([0x77, 0x4f, 0x46, 0x32, 0, 1, 0, 0]))).not.toThrow());

  it.each([
    ['a TTF', [0x00, 0x01, 0x00, 0x00, 0x00], '00 01 00 00'],
    ['a WOFF 1', [0x77, 0x4f, 0x46, 0x46, 0x00], '77 4f 46 46'],
    ['an OTF', [0x4f, 0x54, 0x54, 0x4f], '4f 54 54 4f'],
  ])('%s renamed .woff2 is UNSUPPORTED_FONT citing what it starts with', (_kind, bytes, head) =>
    expect(() => requireWoff2(new Uint8Array(bytes))).toThrow(
      expect.objectContaining({
        code: 'UNSUPPORTED_FONT',
        message: expect.stringContaining(`start with ${head}; expected a WOFF2 font`),
      }),
    ),
  );

  it('an empty file is UNSUPPORTED_FONT', () =>
    expect(() => requireWoff2(new Uint8Array())).toThrow(
      expect.objectContaining({ message: expect.stringContaining('start with nothing') }),
    ));
});

describe('requireCampaignArtFor', () => {
  it.each(['cover', 'campaign_banner'] as const)(
    'refuses a %s image on Grátis and Apoiador, naming campaignArt and the plan',
    (purpose) => {
      for (const plan of ['free', 'apoiador'] as const) {
        const refusal = (() => {
          try {
            requireCampaignArtFor(purpose, PLAN_LIMITS[plan]);
          } catch (error) {
            return error;
          }
          return null;
        })();
        expect(refusal).toBeInstanceOf(PlanLimitError);
        expect(refusal).toMatchObject({ resource: 'campaignArt', limit: 0, plan });
      }
    },
  );

  it.each(['cover', 'campaign_banner'] as const)(
    'lets a %s image through on Narrador',
    (purpose) => {
      expect(() => requireCampaignArtFor(purpose, PLAN_LIMITS.narrador)).not.toThrow();
    },
  );

  it.each(['campaign_photo', 'token', 'library_image'] as const)(
    'never refuses a %s, whatever the plan: the photo stays on Grátis',
    (purpose) => {
      expect(() => requireCampaignArtFor(purpose, PLAN_LIMITS.free)).not.toThrow();
    },
  );
});

describe('chat_image', () => {
  it('stays animated on any plan, like an aura', () => {
    expect(animationFor('chat_image', ANIMATION, false)).toEqual(ANIMATION);
  });

  it('is protected, sent by any member through the generic routes', () => {
    expect(isProtectedAssetPurpose('chat_image')).toBe(true);
    expect(isMasterOnlyAssetPurpose('chat_image')).toBe(false);
    expect(dedicatedEndpointOf('chat_image')).toBeNull();
  });

  it('is the one purpose a spectator may send', () => {
    expect(isSpectatorAssetPurpose('chat_image')).toBe(true);
    expect(isSpectatorAssetPurpose('token')).toBe(false);
    expect(isSpectatorAssetPurpose('background')).toBe(false);
  });
});

describe('maxBytesFor', () => {
  const BYTES = { default: LIMIT, chat_image: 10 * MIB };

  it('a purpose named in the limits takes its own, any other the default', () => {
    expect(maxBytesFor('chat_image', BYTES)).toBe(10 * MIB);
    expect(maxBytesFor('token', BYTES)).toBe(LIMIT);
  });

  it('a chat picture one byte above 10 MiB is refused citing its size and the limit', () => {
    expect(() => requireSize(10 * MIB + 1, maxBytesFor('chat_image', BYTES))).toThrow(
      `${10 * MIB + 1}`,
    );
  });
});
