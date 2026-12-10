import { useSessionStore } from '@core/session/SessionStore';
import {
  buildCategoryTree,
  computeCategoryReferenceTotal,
  type CategoryRecord,
  type CategoryReferenceCounts,
  type CategoryTreeNode,
  type CategoryTxType,
} from '../domain/CategoryPolicy';
import type { CategoryRepository } from '../repositories/CategoryRepository';

export interface ArchiveCategoryResult {
  readonly archivedIds: readonly string[];
  readonly activeScheduledCount: number;
}

export class CategoryUseCases {
  constructor(private readonly categoryRepo: CategoryRepository) {}

  async seedDefaultCategories(): Promise<{ insertedCount: number }> {
    const res = await this.categoryRepo.seedDefaultCategories();
    if (res.insertedCount > 0) {
      useSessionStore.getState().bumpFocusTick();
    }
    return res;
  }

  async listCategories(
    options: { readonly txType?: CategoryTxType; readonly includeArchived?: boolean } = {}
  ): Promise<CategoryRecord[]> {
    return this.categoryRepo.listAll(options);
  }

  async listCategoryTree(
    txType: CategoryTxType,
    includeArchived = false
  ): Promise<CategoryTreeNode[]> {
    const all = await this.categoryRepo.listAll({ txType, includeArchived });
    return buildCategoryTree(all, { txType, includeArchived });
  }

  async listActivePickerTree(txType: CategoryTxType): Promise<CategoryTreeNode[]> {
    const all = await this.categoryRepo.listAll({ txType, includeArchived: false });
    return buildCategoryTree(all, { txType, includeArchived: false });
  }

  async listActiveParents(txType: CategoryTxType, excludeId?: string): Promise<CategoryRecord[]> {
    const all = await this.categoryRepo.listAll({ txType, includeArchived: false });
    return all.filter((c) => c.parentId === null && c.id !== excludeId);
  }

  async getCategoryDetails(id: string): Promise<{
    readonly category: CategoryRecord | null;
    readonly references: CategoryReferenceCounts;
    readonly totalReferences: number;
    readonly hasChildren: boolean;
  }> {
    const [category, references, hasChildren] = await Promise.all([
      this.categoryRepo.getById(id),
      this.categoryRepo.getReferenceCounts(id),
      this.categoryRepo.hasChildren(id),
    ]);
    return {
      category,
      references,
      totalReferences: computeCategoryReferenceTotal(references),
      hasChildren,
    };
  }

  async createCategory(input: {
    readonly name: string;
    readonly txType: CategoryTxType;
    readonly parentId: string | null;
    readonly iconName: string;
    readonly colorHex: string;
  }): Promise<CategoryRecord> {
    const created = await this.categoryRepo.createCategory(input);
    useSessionStore.getState().bumpFocusTick();
    return created;
  }

  async updateCategory(
    id: string,
    input: {
      readonly name: string;
      readonly txType: CategoryTxType;
      readonly parentId: string | null;
      readonly iconName: string;
      readonly colorHex: string;
    }
  ): Promise<CategoryRecord> {
    const updated = await this.categoryRepo.updateCategory(id, input);
    useSessionStore.getState().bumpFocusTick();
    return updated;
  }

  async archiveCategory(id: string): Promise<ArchiveCategoryResult> {
    const result = await this.categoryRepo.archiveCategory(id);
    useSessionStore.getState().bumpFocusTick();
    return result;
  }

  async unarchiveCategories(ids: readonly string[]): Promise<void> {
    await this.categoryRepo.unarchiveCategories(ids);
    useSessionStore.getState().bumpFocusTick();
  }

  async deleteUnusedCategory(id: string): Promise<void> {
    await this.categoryRepo.deleteUnusedCategory(id);
    useSessionStore.getState().bumpFocusTick();
  }
}
