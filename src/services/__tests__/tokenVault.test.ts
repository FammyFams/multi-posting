import { expect, jest, test } from '@jest/globals';
import { CredentialError, TokenVault, type StoredCredential } from '../tokenVault';

const credential: StoredCredential = {
  v: 1,
  platform: 'youtube',
  remoteId: 'channel',
  accessToken: 'fixture',
};
function setup() {
  const values = new Map<string, string>();
  const refresh = jest.fn(async () => ({ accessToken: 'new', expiresAt: 500000 }));
  const vault = new TokenVault({
    now: () => 1000,
    refreshers: { youtube: refresh },
    store: {
      async getItem(key) {
        return values.get(key) ?? null;
      },
      async setItem(key, value) {
        values.set(key, value);
      },
      async deleteItem(key) {
        values.delete(key);
      },
    },
  });
  return { vault, values, refresh, read: () => vault.getAccessToken('a', 'youtube', 'channel') };
}

test('vault binds saved credentials to the account, platform and remote identity', async () => {
  const { vault, read } = setup();
  await vault.save('a', credential);
  expect(await vault.load('a')).toEqual(credential);
  expect(await read()).toBe('fixture');
  await expect(vault.getAccessToken('a', 'youtube', 'other')).rejects.toMatchObject({
    code: 'credential_identity_mismatch',
  });
  await expect(vault.getAccessToken('a', 'instagram', 'channel')).rejects.toBeInstanceOf(CredentialError);
  await vault.remove('a');
  await expect(read()).rejects.toMatchObject({ code: 'credential_missing' });
});

test('refresh is single flight and preserves the refresh token', async () => {
  const { vault, refresh, read } = setup();
  await vault.save('a', { ...credential, expiresAt: 0, refreshToken: 'renew' });
  expect(await Promise.all([read(), read(), read()])).toEqual(['new', 'new', 'new']);
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(await vault.load('a')).toMatchObject({ refreshToken: 'renew', accessToken: 'new' });
});

test('expired credential without refresh requires sign-in', async () => {
  const { vault, read } = setup();
  await vault.save('a', { ...credential, expiresAt: 0 });
  await expect(read()).rejects.toMatchObject({ code: 'token_expired' });
});

test.each(['{', '{}'])('corrupt stored value %s fails closed', async (raw) => {
  const { values, read } = setup();
  values.set('mp.cred.a', raw);
  await expect(read()).rejects.toMatchObject({ code: 'credential_corrupt' });
});
