import 'reflect-metadata';
import {
  Body, Controller, Delete, Get, Headers, HttpCode, HttpException, Injectable, Module, Param, ParseEnumPipe, Patch, Post
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Caller, Entry, HouseholdIncome, IncomeResource, SpringBootIncomeClient } from './income.client';

const incomeResource = new ParseEnumPipe(IncomeResource, { errorHttpStatusCode: 404 });
const benefitDateFields = ['benefitStartDate', 'benefitEndDate'] as const;

function isCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

@Injectable()
class IncomeService {
  private readonly dates = new Intl.DateTimeFormat('en-CA', {
    timeZone: process.env.BUSINESS_TIME_ZONE || 'Asia/Kolkata',
    year: 'numeric', month: '2-digit', day: '2-digit'
  });

  constructor(private readonly downstream: SpringBootIncomeClient) {}

  async workspace(householdId: string, caller: Caller, resource: IncomeResource) {
    const { actorId, members, entries } = await this.downstream.request<HouseholdIncome>(householdId, caller, resource);
    return {
      businessDate: this.dates.format(new Date()),
      groups: members.map(member => ({
        ownerId: member.id,
        name: member.name,
        role: member.role,
        canAdd: member.id === actorId,
        entries: entries.filter(entry => entry.ownerId === member.id)
          .map(entry => ({ ...entry, canEdit: true }))
      }))
    };
  }

  async save(householdId: string, caller: Caller, resource: IncomeResource, body: unknown, id?: string) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new HttpException({ message: 'Expected an income object.' }, 400);
    }
    const input = body as Record<string, unknown>;
    const keys = Object.keys(input);
    const hasBenefits = resource === IncomeResource.SocialSecurity;
    const dateFields = hasBenefits ? benefitDateFields : ['startDate', 'endDate'] as const;
    const allowedFields = ['amount', 'dateAdded', ...dateFields];
    if (id !== undefined) allowedFields.push('ownerId');
    if (resource === IncomeResource.Employment) allowedFields.push('employerName');
    if (!keys.length || keys.some(key => !allowedFields.includes(key))) {
      throw new HttpException({ message: 'Provide supported income fields.' }, 400);
    }
    const fields: Record<string, string> = {};
    if (Object.hasOwn(input, 'ownerId') && (typeof input.ownerId !== 'string' || !input.ownerId.trim())) {
      fields.ownerId = 'Select a household member.';
    }
    if (Object.hasOwn(input, 'employerName') && typeof input.employerName !== 'string') {
      fields.employerName = 'Enter an employer name as text.';
    }
    if (id === undefined || Object.hasOwn(input, 'amount')) {
      const amount = input.amount;
      if (typeof amount !== 'string' || !/^\d+(\.\d+)?$/.test(amount) || !/[1-9]/.test(amount)) {
        fields.amount = 'Enter an amount greater than zero.';
      }
    }
    if (id === undefined || Object.hasOwn(input, 'dateAdded')) {
      const value = input.dateAdded;
      if (!isCalendarDate(value)) {
        fields.dateAdded = 'Enter a valid date.';
      } else if (id === undefined && value < this.dates.format(new Date())) {
        fields.dateAdded = 'Choose today or a future date.';
      }
    }
    const [startField, endField] = dateFields;
    const requireDates = id === undefined;
    for (const field of dateFields) {
      if ((requireDates || Object.hasOwn(input, field)) && !isCalendarDate(input[field])) {
        fields[field] = 'Enter a valid date.';
      }
    }
    const start = input[startField];
    const end = input[endField];
    if (isCalendarDate(start) && start < this.dates.format(new Date())) {
      fields[startField] = 'Choose today or a future date.';
    }
    if (isCalendarDate(start) && isCalendarDate(end) && end <= start) {
      fields[endField] = 'Choose a date after the start date.';
    }
    if (Object.keys(fields).length) {
      throw new HttpException({ message: 'Check the highlighted fields.', fields }, 400);
    }
    const saved = await this.downstream.request<Entry>(
      householdId, caller, resource, id === undefined ? 'POST' : 'PATCH', id, input
    );
    return { ...saved, canEdit: true };
  }

  remove(householdId: string, caller: Caller, resource: IncomeResource, id: string) {
    return this.downstream.request<void>(householdId, caller, resource, 'DELETE', id);
  }
}

@Controller('api/v1/households/:householdId')
class IncomeController {
  constructor(private readonly income: IncomeService) {}

  @Get('income-and-taxes')
  workspace(@Param('householdId') householdId: string,
    @Headers('x-demo-actor') demoActor?: string, @Headers('authorization') authorization?: string) {
    return this.income.workspace(householdId, { demoActor, authorization }, IncomeResource.Employment);
  }

  @Get('other-incomes')
  otherIncome(@Param('householdId') householdId: string,
    @Headers('x-demo-actor') demoActor?: string, @Headers('authorization') authorization?: string) {
    return this.income.workspace(householdId, { demoActor, authorization }, IncomeResource.Other);
  }

  @Get('social-security-incomes')
  socialSecurityIncome(@Param('householdId') householdId: string,
    @Headers('x-demo-actor') demoActor?: string, @Headers('authorization') authorization?: string) {
    return this.income.workspace(householdId, { demoActor, authorization }, IncomeResource.SocialSecurity);
  }

  @Post(':resource')
  create(@Param('householdId') householdId: string, @Body() body: unknown,
    @Param('resource', incomeResource) resource: IncomeResource,
    @Headers('x-demo-actor') demoActor?: string, @Headers('authorization') authorization?: string) {
    return this.income.save(householdId, { demoActor, authorization }, resource, body);
  }

  @Patch(':resource/:id')
  update(@Param('householdId') householdId: string, @Param('id') id: string, @Body() body: unknown,
    @Param('resource', incomeResource) resource: IncomeResource,
    @Headers('x-demo-actor') demoActor?: string, @Headers('authorization') authorization?: string) {
    return this.income.save(householdId, { demoActor, authorization }, resource, body, id);
  }

  @Delete(':resource/:id')
  @HttpCode(204)
  async remove(@Param('householdId') householdId: string, @Param('id') id: string,
    @Param('resource', incomeResource) resource: IncomeResource,
    @Headers('x-demo-actor') demoActor?: string, @Headers('authorization') authorization?: string) {
    await this.income.remove(householdId, { demoActor, authorization }, resource, id);
  }
}

@Module({ controllers: [IncomeController], providers: [IncomeService, SpringBootIncomeClient] })
class AppModule {}

export async function createApp() {
  return NestFactory.create(AppModule, { logger: ['error', 'warn'] });
}

if (require.main === module) {
  void createApp().then(app => app.listen(3000, '127.0.0.1'));
}
