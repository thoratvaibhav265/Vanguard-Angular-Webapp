import { Component, Input, OnChanges, OnDestroy } from '@angular/core';
import { Subscription } from 'rxjs';
import { Actor, IncomeApi, IncomeEntry, IncomeGroup, IncomeResource, IncomeValues, Workspace, requestError } from './income-api.service';
import { IncomeDialogConfig } from './income-dialog.component';

@Component({
  selector: 'app-income-section',
  templateUrl: './income-section.component.html'
})
export class IncomeSectionComponent implements OnChanges, OnDestroy {
  @Input() actor!: Actor;
  @Input() resource!: IncomeResource;
  @Input() title!: string;
  workspace?: Workspace;
  dialog?: IncomeDialogConfig;
  saveConfirmed = false;
  readonly saveConfirmation: IncomeDialogConfig = {
    title: 'Saved successfully',
    notice: 'Your income entry has been saved.'
  };
  loading = false;
  error = '';
  status = '';
  private loadRequest?: Subscription;
  private deletedId?: string;

  constructor(private readonly api: IncomeApi) {}

  get hasBenefitDates() {
    return this.resource === 'social-security-incomes';
  }

  get hasEmployerName() {
    return this.resource === 'employment-incomes';
  }

  get hasEntries() {
    return this.workspace?.groups.some(group => group.entries.length > 0) ?? false;
  }

  get ownGroup() {
    return this.workspace?.groups.find(group => group.canAdd);
  }

  ngOnChanges() {
    this.dialog = undefined;
    this.saveConfirmed = false;
    this.load();
  }

  ngOnDestroy() {
    this.loadRequest?.unsubscribe();
  }

  load() {
    this.loadRequest?.unsubscribe();
    this.workspace = undefined;
    this.loading = true;
    this.error = '';
    this.status = '';
    this.loadRequest = this.api.load(this.actor, this.resource).subscribe({
      next: workspace => {
        const groups = [...workspace.groups].sort((left, right) =>
          Number(left.role === 'Spouse') - Number(right.role === 'Spouse')
        );
        this.workspace = { ...workspace, groups };
        this.loading = false;
      },
      error: error => {
        this.error = requestError(error).message;
        this.loading = false;
      }
    });
  }

  edit(group: IncomeGroup, entry?: IncomeEntry) {
    const workspace = this.workspace;
    if (!workspace) return;
    const actor = this.actor;
    this.dialog = {
      title: (entry ? 'Edit ' : 'Add ') + this.title.toLowerCase(),
      person: group.name,
      ownerOptions: entry ? workspace.groups : undefined,
      businessDate: workspace.businessDate,
      hasEmployerName: this.hasEmployerName,
      hasBenefitDates: this.hasBenefitDates,
      entry,
      save: values => {
        if (!entry) return this.api.create(actor, this.resource, { ...values, dateAdded: workspace.businessDate });
        const changes: Partial<IncomeValues> = {};
        for (const field of ['ownerId', 'amount', 'employerName', 'startDate', 'endDate', 'benefitStartDate', 'benefitEndDate'] as const) {
          if (values[field] !== undefined && values[field] !== entry[field]) changes[field] = values[field];
        }
        return this.api.update(actor, this.resource, entry.id,
          Object.keys(changes).length ? changes : { amount: values.amount });
      }
    };
  }

  confirmDelete(group: IncomeGroup, entry: IncomeEntry) {
    const actor = this.actor;
    this.deletedId = entry.id;
    this.dialog = {
      title: 'Delete ' + this.title.toLowerCase() + '?',
      person: group.name,
      hasBenefitDates: this.hasBenefitDates,
      entry,
      remove: () => this.api.remove(actor, this.resource, entry.id)
    };
  }

  onSaved(entry: IncomeEntry) {
    for (const group of this.workspace?.groups ?? []) {
      if (group.ownerId !== entry.ownerId) {
        group.entries = group.entries.filter(item => item.id !== entry.id);
        continue;
      }
      if (group.entries.some(item => item.id === entry.id)) {
        group.entries = group.entries.map(item => item.id === entry.id ? entry : item);
      } else {
        group.entries = [...group.entries, entry];
      }
    }
    this.status = '';
    this.dialog = undefined;
    this.saveConfirmed = true;
  }

  onRemoved() {
    for (const group of this.workspace?.groups ?? []) {
      group.entries = group.entries.filter(entry => entry.id !== this.deletedId);
    }
    this.status = 'Income deleted.';
    this.dialog = undefined;
  }
}
