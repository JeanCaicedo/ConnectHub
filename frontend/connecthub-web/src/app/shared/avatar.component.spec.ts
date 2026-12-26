import { avatarTraits } from './avatar.component';

describe('avatarTraits', () => {
  it('da siempre la misma cara al mismo nombre y varía entre nombres', () => {
    expect(avatarTraits('ana')).toEqual(avatarTraits('ana'));
    const faces = ['ana', 'luis', 'marta', 'omar.dev', 'ñandú'].map(n => JSON.stringify(avatarTraits(n)));
    expect(new Set(faces).size).toBe(5);
  });
});
