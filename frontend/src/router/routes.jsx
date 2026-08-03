import { lazy } from 'react';

import { Navigate } from 'react-router-dom';

const Logout = lazy(() => import('@/pages/Logout.jsx'));
const NotFound = lazy(() => import('@/pages/NotFound.jsx'));


const Customer = lazy(() => import('@/pages/Customer'));
const Lead = lazy(() => import('@/pages/Lead'));
const LeadKanban = lazy(() => import('@/pages/Lead/LeadKanban'));
const Booking = lazy(() => import('@/pages/Booking'));
const Project = lazy(() => import('@/pages/Project'));
const Unit = lazy(() => import('@/pages/Unit'));
const DashboardModule = lazy(() => import('@/modules/DashboardModule'));
const Invoice = lazy(() => import('@/pages/Invoice'));
const InvoiceCreate = lazy(() => import('@/pages/Invoice/InvoiceCreate'));

const InvoiceRead = lazy(() => import('@/pages/Invoice/InvoiceRead'));
const InvoiceUpdate = lazy(() => import('@/pages/Invoice/InvoiceUpdate'));
const InvoiceRecordPayment = lazy(() => import('@/pages/Invoice/InvoiceRecordPayment'));

const Payment = lazy(() => import('@/pages/Payment/index'));
const PaymentRead = lazy(() => import('@/pages/Payment/PaymentRead'));
const PaymentUpdate = lazy(() => import('@/pages/Payment/PaymentUpdate'));

const Quote = lazy(() => import('@/pages/Quote'));
const QuoteCreate = lazy(() => import('@/pages/Quote/QuoteCreate'));
const QuoteRead = lazy(() => import('@/pages/Quote/QuoteRead'));
const QuoteUpdate = lazy(() => import('@/pages/Quote/QuoteUpdate'));
const Taxes = lazy(() => import('@/pages/Taxes'));
const PaymentMode = lazy(() => import('@/pages/PaymentMode'));

const Settings = lazy(() => import('@/pages/Settings/Settings'));


const Profile = lazy(() => import('@/pages/Profile'));

const AdminUsers = lazy(() => import('@/pages/Admin'));
const RegisterUser = lazy(() => import('@/pages/RegisterUser'));

const About = lazy(() => import('@/pages/About'));
const Reports = lazy(() => import('@/pages/Reports'));
const SalespersonReports = lazy(() => import('@/pages/Reports/SalespersonReports'));

let routes = {
  default: [
    {
      path: '/login',
      element: <Navigate to="/" />,
    },
    {
      path: '/logout',
      element: <Logout />,
    },
    {
      path: '/about',
      element: <About />,
    },
    {
      path: '/',
      element: <DashboardModule />,
    },
    {
      path: '/customer',
      element: <Customer />,
    },
    {
      path: '/lead',
      element: <Lead />,
    },
    {
      path: '/lead/kanban',
      element: <LeadKanban />,
    },
    {
      path: '/booking',
      element: <Booking />,
    },
    {
      path: '/project',
      element: <Project />,
    },
    {
      path: '/unit',
      element: <Unit />,
    },

    {
      path: '/invoice',
      element: <Invoice />,
    },
    {
      path: '/invoice/create',
      element: <InvoiceCreate />,
    },
    {
      path: '/invoice/read/:id',
      element: <InvoiceRead />,
    },
    {
      path: '/invoice/update/:id',
      element: <InvoiceUpdate />,
    },
    {
      path: '/invoice/pay/:id',
      element: <InvoiceRecordPayment />,
    },
    {
      path: '/quote',
      element: <Quote />,
    },
    {
      path: '/quote/create',
      element: <QuoteCreate />,
    },
    {
      path: '/quote/read/:id',
      element: <QuoteRead />,
    },
    {
      path: '/quote/update/:id',
      element: <QuoteUpdate />,
    },
    {
      path: '/payment',
      element: <Payment />,
    },
    {
      path: '/payment/read/:id',
      element: <PaymentRead />,
    },
    {
      path: '/payment/update/:id',
      element: <PaymentUpdate />,
    },

    {
      path: '/settings',
      element: <Settings />,
    },
    {
      path: '/settings/edit/:settingsKey',
      element: <Settings />,
    },
    {
      path: '/payment/mode',
      element: <PaymentMode />,
    },
    {
      path: '/taxes',
      element: <Taxes />,
    },

    {
      path: '/profile',
      element: <Profile />,
    },
    {
      path: '/users',
      element: <AdminUsers />,
    },
    {
      path: '/register-user',
      element: <RegisterUser />,
    },
    {
      path: '/reports',
      element: <Reports />,
    },
    {
      path: '/reports/salesperson',
      element: <SalespersonReports />,
    },
    {
      path: '*',
      element: <NotFound />,
    },
  ],
};

export default routes;
