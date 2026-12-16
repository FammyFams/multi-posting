import type { GroupDefaults } from '../core/types';
import type { Repositories } from '../data/repositories';
import type { GroupsService } from './appServices.types';

export function defaultGroupDefaults(): GroupDefaults {
  return {
    hashtags: [],
    youtube: {
      titleTemplate: '{caption_first_line}',
      descriptionTemplate: '{caption}\n\n{hashtags}',
      privacy: 'private',
      madeForKids: false,
      categoryId: '22',
      tags: [],
    },
    instagram: { captionTemplate: '{caption}\n\n{hashtags}', shareToFeed: true },
  };
}

export function createGroupsService(repo: Repositories, uuid: () => string): GroupsService {
  function checked(name: string) {
    if (!name.trim()) throw new Error('Enter a group name.');
    return name.trim();
  }
  return {
    defaultGroupDefaults,
    list: repo.listGroups,
    async create(name, defaults) {
      const now = Date.now();
      const groups = await repo.listGroups();
      const group = {
        id: uuid(),
        name: checked(name),
        defaults: { ...defaultGroupDefaults(), ...defaults },
        memberAccountIds: [],
        sortOrder: (groups.at(-1)?.sortOrder ?? -1) + 1,
        createdAt: now,
        updatedAt: now,
      };
      await repo.createGroup(group);
      return group;
    },
    async rename(id, name) {
      await repo.renameGroup(id, checked(name));
    },
    async remove(id) {
      await repo.deleteGroup(id);
    },
    setMembers: (id, ids) => repo.setMembers(id, [...new Set(ids)]),
    async updateDefaults(id, defaults) {
      await repo.updateDefaults(id, defaults);
    },
  };
}
