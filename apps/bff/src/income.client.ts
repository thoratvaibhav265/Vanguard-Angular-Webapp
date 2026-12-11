import { HttpException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';

export interface Entry {
  id: string;
  ownerId: string;
  amount: string;
  dateAdded: string;
  employerName?: string;
  startDate?: string;
  endDate?: string;
  benefitStartDate?: string;
  benefitEndDate?: string;
}

export interface HouseholdIncome {
  actorId: string;
  members: { id: string; name: string; role: 'Investor' | 'Spouse' }[];
  entries: Entry[];
}

export interface Caller {
  demoActor?: string;
  authorization?: string;
}

export enum IncomeResource {
  Employment = 'employment-incomes',
  Other = 'other-incomes',
  SocialSecurity = 'social-security-incomes'
}

@Injectable()
export class SpringBootIncomeClient {
  private readonly liveUrl = process.env.SPRING_BOOT_BASE_URL;

  async request<T>(householdId: string, caller: Caller, resource: IncomeResource,
    method = 'GET', id?: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Correlation-Id': randomUUID()
    };
    if (this.liveUrl) {
      if (!caller.authorization?.startsWith('Bearer ')) {
        throw new HttpException({ message: 'Sign in to continue.' }, 401);
      }
      headers.Authorization = caller.authorization;
    } else {
      if (caller.demoActor !== 'investor' && caller.demoActor !== 'spouse') {
        throw new HttpException({ message: 'Select a demo household member.' }, 401);
      }
      headers['X-Actor-Id'] = caller.demoActor;
    }

    const collection = '/api/v1/households/' + encodeURIComponent(householdId) + '/' + resource;
    const path = id === undefined ? collection : collection + '/' + encodeURIComponent(id);
    const timeout = AbortSignal.timeout(5000);
    try {
      const mockPort = Number(process.env.MOCK_DOWNSTREAM_PORT || 3001);
      const response = await fetch(new URL(path, this.liveUrl || 'http://127.0.0.1:' + mockPort), {
        method, headers, body: body === undefined ? undefined : JSON.stringify(body),
        signal: timeout, redirect: 'error'
      });
      if (response.status === 204) return undefined as T;
      if ([400, 401, 403, 404, 409].includes(response.status)) {
        const error = await response.json().catch(() => ({ message: 'The income request was rejected.' }));
        throw new HttpException(error, response.status);
      }
      if (!response.ok) throw new Error('Unexpected downstream response');
      return await response.json() as T;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw new HttpException(
        { message: timeout.aborted ? 'The income service timed out.' : 'The income service is unavailable.' },
        timeout.aborted ? 504 : 502
      );
    }
  }
}
