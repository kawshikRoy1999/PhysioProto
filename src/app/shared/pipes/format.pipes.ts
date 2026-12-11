import { Pipe, PipeTransform } from '@angular/core';
import { DATA } from '../../core/data/dataset';
import { DepartmentId } from '../../core/data/models';
import {
  formatChangePct, formatDate, formatHours, formatINR, formatLakh, formatNumber, formatPct, formatPp,
} from '../../core/utils/format';

@Pipe({ name: 'inr' })
export class InrPipe implements PipeTransform { transform(v: number | null | undefined) { return formatINR(v); } }

@Pipe({ name: 'lakh' })
export class LakhPipe implements PipeTransform { transform(v: number | null | undefined, force = false) { return formatLakh(v, { forceLakh: force }); } }

@Pipe({ name: 'pct' })
export class PctPipe implements PipeTransform { transform(v: number | null | undefined) { return formatPct(v); } }

@Pipe({ name: 'changePct' })
export class ChangePctPipe implements PipeTransform { transform(v: number | null | undefined) { return formatChangePct(v); } }

@Pipe({ name: 'pp' })
export class PpPipe implements PipeTransform { transform(v: number | null | undefined) { return formatPp(v); } }

@Pipe({ name: 'num' })
export class NumPipe implements PipeTransform { transform(v: number | null | undefined) { return formatNumber(v); } }

@Pipe({ name: 'hours' })
export class HoursPipe implements PipeTransform { transform(v: number | null | undefined) { return formatHours(v); } }

@Pipe({ name: 'pqDate' })
export class PqDatePipe implements PipeTransform { transform(v: string | null | undefined) { return formatDate(v); } }

@Pipe({ name: 'deptName' })
export class DeptNamePipe implements PipeTransform {
  transform(id: string | null | undefined) { return id ? DATA.departmentById.get(id as DepartmentId)?.name ?? id : '—'; }
}

@Pipe({ name: 'locName' })
export class LocNamePipe implements PipeTransform {
  transform(id: string | null | undefined) { return id ? DATA.locationById.get(id)?.name ?? id : 'All sites'; }
}

@Pipe({ name: 'staffName' })
export class StaffNamePipe implements PipeTransform {
  transform(id: string | null | undefined) { return id ? DATA.staffById.get(id)?.name ?? id : '—'; }
}

@Pipe({ name: 'clientName' })
export class ClientNamePipe implements PipeTransform {
  transform(id: string | null | undefined) { return id ? DATA.clientById.get(id)?.name ?? id : '—'; }
}

export const FORMAT_PIPES = [
  InrPipe, LakhPipe, PctPipe, ChangePctPipe, PpPipe, NumPipe, HoursPipe, PqDatePipe,
  DeptNamePipe, LocNamePipe, StaffNamePipe, ClientNamePipe,
] as const;
