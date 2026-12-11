/** Shared building blocks — import `SHARED` into feature components. */
import { BadgeComponent } from './components/badge.component';
import { ChartComponent } from './components/chart.component';
import { CellDirective, DataTableComponent } from './components/data-table.component';
import { IconComponent } from './components/icon.component';
import { InfoPopoverComponent } from './components/info-popover.component';
import { KpiTileComponent } from './components/kpi-tile.component';
import {
  EmptyStateComponent, PageHeaderComponent, PanelComponent, TabsComponent, TargetBarComponent,
} from './components/layout-bits.components';
import { DrawerComponent, ModalComponent } from './components/overlay.components';
import { DatePickerComponent } from './components/date-picker.component';
import { SelectComponent } from './components/select.component';
import { StatusComponent } from './components/status.component';
import { SourceBadgeComponent } from './components/source-badge.component';
import { FORMAT_PIPES } from './pipes/format.pipes';

export * from './components/badge.component';
export * from './components/chart.component';
export * from './components/data-table.component';
export * from './components/icon.component';
export * from './components/info-popover.component';
export * from './components/kpi-tile.component';
export * from './components/layout-bits.components';
export * from './components/overlay.components';
export * from './components/date-picker.component';
export * from './components/select.component';
export * from './components/source-badge.component';
export * from './components/status.component';
export * from './components/source-logo.component';
export * from './pipes/format.pipes';
export * from './kpi-definitions';
export * from './palette';

import { SourceLogoComponent } from './components/source-logo.component';

export const SHARED = [
  BadgeComponent, ChartComponent, CellDirective, DataTableComponent, IconComponent, InfoPopoverComponent,
  KpiTileComponent, EmptyStateComponent, PageHeaderComponent, PanelComponent, TabsComponent, TargetBarComponent,
  DrawerComponent, ModalComponent, DatePickerComponent, SelectComponent, SourceBadgeComponent, SourceLogoComponent, StatusComponent, ...FORMAT_PIPES,
] as const;
