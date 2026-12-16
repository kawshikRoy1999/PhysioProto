import { Routes } from '@angular/router';
import { ShellComponent, ScreenData } from './layout/shell.component';

const d = (x: ScreenData) => x;

export const routes: Routes = [
  {
    path: '',
    component: ShellComponent,
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', title: 'Business Overview · PhysioQinesis', data: d({ title: 'Business Overview', screen: 'S01' }),
        loadComponent: () => import('./features/dashboard/dashboard.page').then(m => m.DashboardPage) },
      { path: 'brief', redirectTo: 'priorities' }, // earlier address
      { path: 'priorities', title: 'Today’s Priorities · PhysioQinesis', data: d({ title: 'Today’s Priorities', screen: 'S10' }),
        loadComponent: () => import('./features/priorities/priorities.page').then(m => m.PrioritiesPage) },
      { path: 'opportunities', title: 'Opportunities · PhysioQinesis', data: d({ title: 'Revenue and Opportunity Intelligence', screen: 'S11' }),
        loadComponent: () => import('./features/opportunities/opportunities.page').then(m => m.OpportunitiesPage) },
      { path: 'planning', title: 'Growth Planning · PhysioQinesis', data: d({ title: 'Growth Planning', screen: 'S12' }),
        loadComponent: () => import('./features/planning/planning.page').then(m => m.PlanningPage) },
      { path: 'leads', title: 'Lead board · PhysioQinesis', data: d({ title: 'Lead board', screen: 'S14' }),
        loadComponent: () => import('./features/front-desk/lead-board.page').then(m => m.LeadBoardPage) },
      { path: 'appointments', title: 'Appointment board · PhysioQinesis',
        data: d({ title: 'Appointment board', screen: 'S15', filters: 'no-period', filterNote: 'The board shows one day at a time, so the period does not apply. Location and department still filter it.' }),
        loadComponent: () => import('./features/front-desk/appointment-board.page').then(m => m.AppointmentBoardPage) },
      { path: 'appointments/missed', title: 'Missed appointments · PhysioQinesis',
        data: d({ title: 'Missed appointments', screen: 'S16', filters: 'no-period', filterNote: 'Missed appointments of all dates are shown, so the period does not apply. Location and department still filter the list.' }),
        loadComponent: () => import('./features/front-desk/missed-appointments.page').then(m => m.MissedAppointmentsPage) },
      { path: 'appointments/:id', title: 'Appointment · PhysioQinesis',
        data: d({ title: 'Appointment', screen: 'S17', filters: 'profile', filterNote: 'One appointment. Your filters are kept for when you go back.' }),
        loadComponent: () => import('./features/front-desk/appointment.page').then(m => m.AppointmentPage) },
      { path: 'experiences', redirectTo: 'later-phases' }, // earlier address
      { path: 'later-phases', title: 'Later phases · PhysioQinesis',
        data: d({ title: 'Later phases', screen: 'S13', filters: 'none', filterNote: 'A proposal for later. Filters do not apply to this screen.' }),
        loadComponent: () => import('./features/later-phases/later-phases.page').then(m => m.LaterPhasesPage) },
      { path: 'departments', title: 'Department Overview · PhysioQinesis', data: d({ title: 'Department Overview', screen: 'S02' }),
        loadComponent: () => import('./features/departments/department-overview.page').then(m => m.DepartmentOverviewPage) },
      { path: 'departments/:id', title: 'Department Detail · PhysioQinesis', data: d({ title: 'Department Detail', screen: 'S03' }),
        loadComponent: () => import('./features/departments/department-detail.page').then(m => m.DepartmentDetailPage) },
      { path: 'journey', title: 'Patient Journey · PhysioQinesis', data: d({ title: 'Patient Journey', screen: 'S04' }),
        loadComponent: () => import('./features/journey/journey.page').then(m => m.JourneyPage) },
      { path: 'clients/:id', redirectTo: 'patients/:id' }, // links shared before "client" became "patient"
      { path: 'patients/:id', title: 'Patient Profile · PhysioQinesis',
        data: d({ title: 'Patient Profile', screen: 'S05', filters: 'profile', filterNote: 'This profile always shows the patient’s full history. Your filters are kept for when you go back.' }),
        loadComponent: () => import('./features/clients/client-360.page').then(m => m.Client360Page) },
      { path: 'utilisation', title: 'Staff & Resources · PhysioQinesis', data: d({ title: 'Staff & Resources', screen: 'S06' }),
        loadComponent: () => import('./features/utilisation/utilisation.page').then(m => m.UtilisationPage) },
      { path: 'reports', pathMatch: 'full', redirectTo: 'reports/revenue' },
      { path: 'reports/:type', title: 'Reports · PhysioQinesis', data: d({ title: 'Reports & Analytics', screen: 'S07' }),
        loadComponent: () => import('./features/reports/reports.page').then(m => m.ReportsPage) },
      { path: 'integrations', title: 'Connected Systems · PhysioQinesis',
        data: d({ title: 'Connected Systems', screen: 'S08', filters: 'none', filterNote: 'Snapshot of 30 Nov 2026. Filters do not apply to this screen.' }),
        loadComponent: () => import('./features/integrations/integrations.page').then(m => m.IntegrationsPage) },
      { path: 'actions', title: 'Action Centre · PhysioQinesis',
        data: d({ title: 'Action Centre', screen: 'S09', filters: 'no-period', filterNote: 'Actions from all dates are shown, so the period does not apply. Location and department still filter the list.' }),
        loadComponent: () => import('./features/actions/action-centre.page').then(m => m.ActionCentrePage) },
      { path: '**', title: 'Page not found · PhysioQinesis', data: d({ title: 'Page not found', screen: '404' }),
        loadComponent: () => import('./features/not-found/not-found.page').then(m => m.NotFoundPage) },
    ],
  },
];
