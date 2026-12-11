import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';

export type Actor = 'investor' | 'spouse';
export type IncomeResource = 'employment-incomes' | 'other-incomes' | 'social-security-incomes';
export interface IncomeValues {
  ownerId?: string;
  amount: string;
  dateAdded: string;
  employerName?: string;
  startDate?: string;
  endDate?: string;
  benefitStartDate?: string;
  benefitEndDate?: string;
}
export interface IncomeEntry extends IncomeValues {
  id: string;
  ownerId: string;
  canEdit: boolean;
}
export interface IncomeGroup {
  ownerId: string;
  name: string;
  role: 'Investor' | 'Spouse';
  canAdd: boolean;
  entries: IncomeEntry[];
}
export interface Workspace {
  businessDate: string;
  groups: IncomeGroup[];
}

@Injectable({ providedIn: 'root' })
export class IncomeApi {
  private readonly root = '/api/v1/households/demo-household';

  constructor(private readonly http: HttpClient) {}

  load(actor: Actor, resource: IncomeResource) {
    const path = resource === 'employment-incomes' ? 'income-and-taxes' : resource;
    return this.http.get<Workspace>(this.root + '/' + path, this.options(actor));
  }

  create(actor: Actor, resource: IncomeResource, values: IncomeValues) {
    return this.http.post<IncomeEntry>(this.root + '/' + resource, values, this.options(actor));
  }

  update(actor: Actor, resource: IncomeResource, id: string, values: Partial<IncomeValues>) {
    const url = this.root + '/' + resource + '/' + encodeURIComponent(id);
    return this.http.patch<IncomeEntry>(url, values, this.options(actor));
  }

  remove(actor: Actor, resource: IncomeResource, id: string) {
    const url = this.root + '/' + resource + '/' + encodeURIComponent(id);
    return this.http.delete<void>(url, this.options(actor));
  }

  private options(actor: Actor) {
    return { headers: { 'X-Demo-Actor': actor } };
  }
}

export function requestError(error: unknown): { message: string; fields?: Partial<IncomeValues> } {
  if (error instanceof HttpErrorResponse && typeof error.error?.message === 'string') {
    return error.error;
  }
  return { message: 'The request could not be completed. Try again.' };
}
