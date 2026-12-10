import { useSessionStore } from '@core/session/SessionStore';
import type { TagRecord } from '../domain/TagPolicy';
import type { TagRepository } from '../repositories/TagRepository';

export class TagUseCases {
  constructor(private readonly tagRepo: TagRepository) {}

  async listTags(): Promise<TagRecord[]> {
    return this.tagRepo.listAll();
  }

  async createTag(input: { readonly name: string; readonly colorHex?: string | null }): Promise<TagRecord> {
    const created = await this.tagRepo.createTag(input);
    useSessionStore.getState().bumpFocusTick();
    return created;
  }

  async updateTag(
    id: string,
    input: { readonly name: string; readonly colorHex?: string | null }
  ): Promise<TagRecord> {
    const updated = await this.tagRepo.updateTag(id, input);
    useSessionStore.getState().bumpFocusTick();
    return updated;
  }

  async mergeTags(sourceTagId: string, targetTagId: string): Promise<TagRecord> {
    const merged = await this.tagRepo.mergeTags(sourceTagId, targetTagId);
    useSessionStore.getState().bumpFocusTick();
    return merged;
  }

  async deleteTag(id: string): Promise<void> {
    await this.tagRepo.deleteTag(id);
    useSessionStore.getState().bumpFocusTick();
  }
}
