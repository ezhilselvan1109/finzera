import { nowUtcIso } from '@core/domain/LocalDate';
import { DomainRuleError } from '@core/errors/AppError';
import { useSessionStore } from '@core/session/SessionStore';
import type { TransactionManager } from '@database/TransactionManager';
import type { DebtRecord } from '@features/debts/domain/DebtPolicy';
import type { DebtRepository } from '@features/debts/repositories/DebtRepository';
import {
  aggregateContactCurrencyPositions,
  assertContactDeletable,
  validateContactInput,
  type ContactCurrencyPosition,
  type ContactListSummary,
  type ContactRecord,
  type SaveContactInput,
} from '../domain/ContactPolicy';
import type { ContactRepository } from '../repositories/ContactRepository';

export interface ContactDetailsSnapshot {
  readonly contact: ContactRecord;
  readonly debts: readonly DebtRecord[];
  readonly currencyPositions: readonly ContactCurrencyPosition[];
}

export class ContactUseCases {
  constructor(
    private readonly txManager: TransactionManager,
    private readonly contactRepo: ContactRepository,
    private readonly debtRepo: DebtRepository
  ) {}

  async listContacts(
    options: { readonly includeArchived?: boolean; readonly searchQuery?: string } = {}
  ): Promise<ContactListSummary[]> {
    const [contacts, debts] = await Promise.all([
      this.contactRepo.listAll(options),
      this.debtRepo.listDebts(),
    ]);

    const debtsByContact = new Map<string, DebtRecord[]>();
    for (const d of debts) {
      const arr = debtsByContact.get(d.contactId) ?? [];
      arr.push(d);
      debtsByContact.set(d.contactId, arr);
    }

    return contacts.map((contact) => {
      const linked = debtsByContact.get(contact.id) ?? [];
      const activeCount = linked.filter((d) => d.status !== 'SETTLED').length;
      return {
        contact,
        activeDebtCount: activeCount,
        totalDebtCount: linked.length,
        currencyPositions: aggregateContactCurrencyPositions(linked),
      };
    });
  }

  async getContactDetails(contactId: string): Promise<ContactDetailsSnapshot> {
    const [contact, debts] = await Promise.all([
      this.contactRepo.getById(contactId),
      this.debtRepo.listDebts({ contactId }),
    ]);
    if (!contact) {
      throw new DomainRuleError(`Contact "${contactId}" was not found.`);
    }
    return {
      contact,
      debts,
      currencyPositions: aggregateContactCurrencyPositions(debts),
    };
  }

  async createContact(input: SaveContactInput): Promise<ContactRecord> {
    const created = await this.txManager.runInTransaction(async (conn) => {
      const valid = validateContactInput(input);
      return this.contactRepo.createInConnection(conn, valid, nowUtcIso());
    });
    useSessionStore.getState().bumpFocusTick();
    return created;
  }

  async updateContact(contactId: string, input: SaveContactInput): Promise<ContactRecord> {
    const updated = await this.txManager.runInTransaction(async (conn) => {
      const existing = await this.contactRepo.getById(contactId, conn);
      if (!existing) {
        throw new DomainRuleError(`Contact "${contactId}" was not found.`);
      }
      const valid = validateContactInput(input);
      return this.contactRepo.updateInConnection(conn, contactId, valid, nowUtcIso());
    });
    useSessionStore.getState().bumpFocusTick();
    return updated;
  }

  async setContactArchived(contactId: string, archived: boolean): Promise<void> {
    await this.txManager.runInTransaction(async (conn) => {
      const existing = await this.contactRepo.getById(contactId, conn);
      if (!existing) {
        throw new DomainRuleError(`Contact "${contactId}" was not found.`);
      }
      await this.contactRepo.setArchivedInConnection(conn, contactId, archived, nowUtcIso());
    });
    useSessionStore.getState().bumpFocusTick();
  }

  async deleteContact(contactId: string): Promise<void> {
    await this.txManager.runInTransaction(async (conn) => {
      const existing = await this.contactRepo.getById(contactId, conn);
      if (!existing) {
        throw new DomainRuleError(`Contact "${contactId}" was not found.`);
      }
      const debtCount = await this.contactRepo.countAllDebtRowsInConnection(conn, contactId);
      assertContactDeletable(debtCount, existing.name);
      await this.contactRepo.deleteInConnection(conn, contactId);
    });
    useSessionStore.getState().bumpFocusTick();
  }
}
