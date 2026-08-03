import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  EyeOutlined,
  EditOutlined,
  DeleteOutlined,
  EllipsisOutlined,
  RedoOutlined,
  ArrowRightOutlined,
  ArrowLeftOutlined,
  UploadOutlined,
  FileExcelOutlined,
  DownOutlined,
  SearchOutlined,
  SortAscendingOutlined,
  TeamOutlined,
  UserDeleteOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import {
  App,
  Dropdown,
  Table,
  Button,
  Input,
  Modal,
  Upload,
  Select,
  Space,
  Tooltip,
  Divider,
  Tag,
} from 'antd';
import { PageHeader } from '@ant-design/pro-layout';

import { useSelector, useDispatch } from 'react-redux';
import { selectCurrentAdmin } from '@/redux/auth/selectors';
import { crud } from '@/redux/crud/actions';
import { selectListItems } from '@/redux/crud/selectors';
import { request } from '@/request';
import useLanguage from '@/locale/useLanguage';
import { dataForTable } from '@/utils/dataStructure';
import LeadPageSizeControl from '@/components/LeadPageSizeControl';
import LeadListFilters from '@/components/LeadListFilters';
import {
  DEFAULT_LEAD_FILTERS,
  appendLeadListFilters,
} from '@/pages/Lead/leadListFilters';
import {
  buildOrderBy,
  enhanceTableColumns,
  normalizeSorterField,
  resolveServerSortField,
} from '@/utils/tableColumns';
import { useMoney, useDate } from '@/settings';

import { generate as uniqueId } from 'shortid';

import { useCrudContext } from '@/context/crud';
import { useLocation } from 'react-router-dom';
import LeadBulkAssignModal from '@/components/LeadBulkAssignModal';
import LeadBulkUnassignModal from '@/components/LeadBulkUnassignModal';
import { getAssignedLeadIds } from '@/pages/Lead/leadAssignmentUtils';

function AddNewItem({ config, type = 'primary', className = '' }) {
  const { crudContextAction } = useCrudContext();
  const { collapsedBox, panel } = crudContextAction;
  const { ADD_NEW_ENTITY } = config;

  const handelClick = () => {
    panel.open();
    collapsedBox.close();
  };

  return (
    <Button
      onClick={handelClick}
      type={type}
      className={className}
      icon={<PlusOutlined />}
    >
      {ADD_NEW_ENTITY}
    </Button>
  );
}
export default function DataTable({ config, extra = [] }) {
  let {
    entity,
    dataTableColumns,
    DATATABLE_TITLE,
    fields,
    searchConfig,
    enableBulkLeadActions,
    disableAdd = false,
    leadSortOptions,
    defaultLeadSortKey = 'hot_first',
    leadPageSizeOptions = [10, 25, 50, 100],
    defaultLeadPageSize = 25,
  } = config;
  const { crudContextAction } = useCrudContext();
  const { panel, collapsedBox, modal, readBox, editBox, advancedBox } = crudContextAction;
  const translate = useLanguage();
  const { notification } = App.useApp();
  const { moneyFormatter } = useMoney();
  const { dateFormat } = useDate();

  const items = [
    {
      label: translate('Show'),
      key: 'read',
      icon: <EyeOutlined />,
    },
    {
      label: translate('Edit'),
      key: 'edit',
      icon: <EditOutlined />,
    },
    ...extra,
    {
      type: 'divider',
    },

    {
      label: translate('Delete'),
      key: 'delete',
      icon: <DeleteOutlined />,
    },
  ];

  const handleRead = (record) => {
    dispatch(crud.currentItem({ data: record }));
    panel.open();
    collapsedBox.open();
    readBox.open();
  };
  function handleEdit(record) {
    dispatch(crud.currentItem({ data: record }));
    dispatch(crud.currentAction({ actionType: 'update', data: record }));
    editBox.open();
    panel.open();
    collapsedBox.open();
  }
  function handleDelete(record) {
    dispatch(crud.currentAction({ actionType: 'delete', data: record }));
    modal.open();
  }

  function handleUpdatePassword(record) {
    dispatch(crud.currentItem({ data: record }));
    dispatch(crud.currentAction({ actionType: 'update', data: record }));
    advancedBox.open();
    panel.open();
    collapsedBox.open();
  }

  let dispatchColumns = [];
  if (fields) {
    dispatchColumns = [...dataForTable({ fields, translate, moneyFormatter, dateFormat })];
  } else {
    dispatchColumns = [...dataTableColumns];
  }

  dataTableColumns = [
    ...dispatchColumns,
    {
      title: '',
      key: 'action',
      render: (_, record) => (
        <Dropdown
          menu={{
            items,
            onClick: ({ key }) => {
              switch (key) {
                case 'read':
                  handleRead(record);
                  break;
                case 'edit':
                  handleEdit(record);
                  break;

                case 'delete':
                  handleDelete(record);
                  break;
                case 'updatePassword':
                  handleUpdatePassword(record);
                  break;

                default:
                  break;
              }
              // else if (key === '2')handleCloseTask
            },
          }}
          trigger={['click']}
        >
          <EllipsisOutlined
            style={{ cursor: 'pointer', fontSize: '24px' }}
            onClick={(e) => e.preventDefault()}
          />
        </Dropdown>
      ),
    },
  ];

  const { result: listResult, isLoading: listIsLoading } = useSelector(selectListItems);

  const { pagination, items: dataSource } = listResult;
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const [sortState, setSortState] = useState({ field: null, order: null });
  const [isBulkCreateOpen, setIsBulkCreateOpen] = useState(false);
  const [bulkInput, setBulkInput] = useState('');
  const [bulkFileName, setBulkFileName] = useState('');
  const [parsedBulkCount, setParsedBulkCount] = useState(0);
  const [isBulkSubmitting, setIsBulkSubmitting] = useState(false);
  const [isExportingDispositions, setIsExportingDispositions] = useState(false);
  const [isBulkAssignOpen, setIsBulkAssignOpen] = useState(false);
  const [isBulkUnassignOpen, setIsBulkUnassignOpen] = useState(false);
  const [listSearchQ, setListSearchQ] = useState('');

  const dispatch = useDispatch();
  const location = useLocation();
  const currentAdmin = useSelector(selectCurrentAdmin);
  const isLeadBulkMode = entity === 'lead' && enableBulkLeadActions;
  const isLeadList = entity === 'lead' && Array.isArray(leadSortOptions) && leadSortOptions.length > 0;
  const showLeadSalespersonFilter = isLeadList && ['admin', 'owner', 'manager'].includes(currentAdmin?.role);
  const [leadSortKey, setLeadSortKey] = useState(defaultLeadSortKey);
  const [leadPageSize, setLeadPageSize] = useState(defaultLeadPageSize);
  const [leadFilters, setLeadFilters] = useState(DEFAULT_LEAD_FILTERS);
  const [salespersonFilterOptions, setSalespersonFilterOptions] = useState([]);
  const [isSalespersonFilterLoading, setIsSalespersonFilterLoading] = useState(false);
  const lastQueryLoadRef = useRef(null);

  const listContext = useMemo(
    () =>
      appendLeadListFilters(
        {
          page: pagination?.current || 1,
          items: leadPageSize,
          q: listSearchQ,
          fields: searchConfig?.searchFields || '',
          sortKey: leadSortKey,
        },
        leadFilters
      ),
    [pagination?.current, leadPageSize, listSearchQ, searchConfig?.searchFields, leadSortKey, leadFilters]
  );

  const withLeadListParams = useCallback(
    (options, filtersOverride) => {
      let next = { ...options };
      const q = String(listSearchQ || '').trim();
      if (q && searchConfig?.searchFields) {
        next = { ...next, q, fields: searchConfig.searchFields };
      }
      return appendLeadListFilters(next, filtersOverride ?? leadFilters);
    },
    [listSearchQ, searchConfig?.searchFields, leadFilters]
  );

  const dispatchList = useCallback(
    (options) => {
      dispatch(crud.list({ entity, options }));
    },
    [dispatch, entity]
  );

  useEffect(() => {
    if (!showLeadSalespersonFilter) return undefined;

    let cancelled = false;
    (async () => {
      setIsSalespersonFilterLoading(true);
      const response = await request.list({
        entity: 'admin',
        options: { filter: 'role', equal: 'employee', page: 1, items: 500 },
      });
      if (cancelled) return;
      setIsSalespersonFilterLoading(false);
      if (response?.success) {
        setSalespersonFilterOptions(
          (response.result || []).map((person) => {
            const name = [person.name, person.surname].filter(Boolean).join(' ');
            const code = person.salesperson_code ? `${person.salesperson_code} — ` : '';
            return {
              value: person.id,
              label: `${code}${name || person.email}`,
            };
          })
        );
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [showLeadSalespersonFilter]);

  const reloadLeadList = useCallback(
    (overrides = {}) => {
      dispatchList(
        withLeadListParams({
          page: 1,
          items: leadPageSize,
          sortKey: leadSortKey,
          ...overrides,
        })
      );
    },
    [dispatchList, leadPageSize, leadSortKey, withLeadListParams]
  );

  const handleLeadFiltersChange = useCallback(
    (nextFilters) => {
      setLeadFilters(nextFilters);
      dispatchList(
        withLeadListParams({ page: 1, items: leadPageSize, sortKey: leadSortKey }, nextFilters)
      );
    },
    [dispatchList, leadPageSize, leadSortKey, withLeadListParams]
  );

  const unassignedOnPageIds = useMemo(() => {
    if (!isLeadBulkMode) return [];
    return (dataSource || [])
      .filter((lead) => {
        if (!lead?.assigned_to) return true;
        if (typeof lead.assigned_to === 'object') return !lead.assigned_to.id;
        return false;
      })
      .map((lead) => lead.id);
  }, [dataSource, isLeadBulkMode]);

  const assignedOnPageIds = useMemo(() => {
    if (!isLeadBulkMode) return [];
    return getAssignedLeadIds(dataSource || []);
  }, [dataSource, isLeadBulkMode]);

  const buildListOptions = useCallback(
    (pagination, sorter, sortOverride) => {
      const isSortEvent = sorter && 'field' in sorter;
      const nextSort = isSortEvent
        ? {
            field: sorter.order ? normalizeSorterField(sorter.field) : null,
            order: sorter.order || null,
          }
        : sortOverride || sortState;

      const options = {
        page: pagination?.current || pagination?.page || 1,
        items:
          pagination?.pageSize ||
          pagination?.items ||
          (isLeadList ? leadPageSize : 10),
      };

      const orderBy = buildOrderBy(
        isSortEvent ? sorter : { field: nextSort.field, order: nextSort.order }
      );

      if (isLeadList) {
        options.sortKey = leadSortKey;
        if (orderBy) {
          options.orderBy = orderBy;
        }
      } else if (orderBy) {
        options.orderBy = orderBy;
      }

      return { options: withLeadListParams(options), nextSort, isSortEvent };
    },
    [entity, isLeadList, leadPageSize, leadSortKey, sortState, withLeadListParams]
  );

  const handelDataTableLoad = useCallback(
    (pagination, _filters, sorter) => {
      const { options, nextSort, isSortEvent } = buildListOptions(pagination, sorter);

      if (isSortEvent) {
        setSortState(nextSort);
        if (sorter.order && !resolveServerSortField(sorter)) {
          return;
        }
      }

      dispatchList(options);
    },
    [buildListOptions, dispatchList]
  );

  const reloadTable = useCallback(() => {
    const { options } = buildListOptions(
      {
        current: 1,
        pageSize: isLeadList ? leadPageSize : pagination?.pageSize,
      },
      null,
      sortState
    );
    dispatchList(options);
  }, [
    buildListOptions,
    dispatchList,
    isLeadList,
    leadPageSize,
    pagination,
    sortState,
  ]);

  const tableColumns = enhanceTableColumns(dataTableColumns, {
    sortState,
    serverSideOnly: isLeadList,
  });

  const filterTable = (e) => {
    const value = e.target.value;
    setListSearchQ(value);
    const trimmed = value.trim();
    const options = isLeadList
      ? withLeadListParams({
          page: 1,
          items: leadPageSize,
          sortKey: leadSortKey,
          ...(trimmed && searchConfig?.searchFields
            ? { q: trimmed, fields: searchConfig.searchFields }
            : {}),
        })
      : {
          page: 1,
          items: pagination?.pageSize || 10,
          ...(trimmed && searchConfig?.searchFields
            ? { q: trimmed, fields: searchConfig.searchFields }
            : {}),
        };
    dispatchList(options);
  };

  const dispatcher = () => {
    const params = new URLSearchParams(location.search);
    const query = (params.get('q') || '').trim();
    const assignedToParam = params.get('assignedTo');
    setListSearchQ(query);

    let filtersForLoad = leadFilters;
    if (isLeadList && assignedToParam) {
      const assignedTo = parseInt(assignedToParam, 10);
      if (assignedTo > 0) {
        filtersForLoad = { ...DEFAULT_LEAD_FILTERS, assignedTo };
        setLeadFilters(filtersForLoad);
      }
    }

    const baseOptions = isLeadList
      ? appendLeadListFilters(
          {
            page: 1,
            items: leadPageSize,
            sortKey: leadSortKey,
            ...(query && searchConfig?.searchFields ? { q: query, fields: searchConfig.searchFields } : {}),
          },
          filtersForLoad
        )
      : {
          page: 1,
          items: 10,
          ...(query && searchConfig?.searchFields ? { q: query, fields: searchConfig.searchFields } : {}),
        };
    dispatchList(baseOptions);
  };

  const handleLeadSortChange = (nextSortKey) => {
    setLeadSortKey(nextSortKey);
    setSortState({ field: null, order: null });
    reloadLeadList({ sortKey: nextSortKey });
  };

  const handleLeadPageSizeChange = (nextSize) => {
    setLeadPageSize(nextSize);
    const options = withLeadListParams({
      page: 1,
      items: nextSize,
      sortKey: leadSortKey,
    });
    const orderBy = buildOrderBy(sortState);
    if (orderBy) {
      options.orderBy = orderBy;
    }
    dispatchList(options);
  };

  useEffect(() => {
    if (lastQueryLoadRef.current === location.search) return;
    lastQueryLoadRef.current = location.search;
    const controller = new AbortController();
    dispatcher();
    return () => {
      controller.abort();
    };
  }, [location.search]);

  const selectedCount = selectedRowKeys.length;

  const tablePaginationConfig = useMemo(() => {
    if (isLeadList) {
      return {
        current: pagination?.current || 1,
        pageSize: leadPageSize,
        total: pagination?.total || 0,
        showSizeChanger: false,
        showTotal: (total, range) => `${range[0]}-${range[1]} of ${total} leads`,
      };
    }
    if (!pagination) return false;
    return {
      ...pagination,
      showSizeChanger: true,
    };
  }, [isLeadList, leadPageSize, pagination]);

  const toLineFields = (line) => {
    const cells = [];
    let current = '';
    let insideQuotes = false;

    for (let i = 0; i < line.length; i += 1) {
      const char = line[i];
      if (char === '"') {
        if (insideQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          insideQuotes = !insideQuotes;
        }
      } else if (char === ',' && !insideQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    cells.push(current.trim());
    return cells;
  };

  const MAX_BULK_LEADS = 1000;

  const parseBulkLeadInput = (rawInput) => {
    const lines = rawInput
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    if (!lines.length) {
      throw new Error('Please add at least one lead row.');
    }

    const headers = toLineFields(lines[0]).map((h) => h.trim());
    const required = [
      'name',
      'company name',
      'email',
      'slab',
      'service',
      'source',
      'contact number',
    ];
    const missing = required.filter((field) => !headers.includes(field));
    if (missing.length) {
      throw new Error(`Missing required columns: ${missing.join(', ')}`);
    }

    const rows = [];
    for (let i = 1; i < lines.length; i += 1) {
      const values = toLineFields(lines[i]);
      if (!values.some(Boolean)) continue;
      const row = {};
      headers.forEach((header, index) => {
        row[header] = (values[index] || '').replace(/^"(.*)"$/, '$1').trim();
      });
      rows.push(row);
    }
    if (rows.length > MAX_BULK_LEADS) {
      throw new Error(`Maximum ${MAX_BULK_LEADS} leads are allowed per upload.`);
    }
    return rows;
  };

  const requiredBulkHeaders = [
    'name',
    'company name',
    'email',
    'slab',
    'service',
    'source',
    'contact number',
  ];

  const sampleBulkCsv = [
    requiredBulkHeaders.join(','),
    'John Doe,Acme Realty,john@example.com,Premium,CRM Automation,Website,9876543210',
  ].join('\n');

  const validateBulkHeaderOrder = (rawInput) => {
    const firstLine = rawInput
      .split('\n')
      .map((line) => line.trim())
      .find(Boolean);

    if (!firstLine) {
      throw new Error('CSV file is empty.');
    }

    const headers = toLineFields(firstLine).map((h) => h.trim());
    const normalizedHeaders = headers.map((header) => header.toLowerCase());
    const hasExactOrder =
      normalizedHeaders.length >= requiredBulkHeaders.length &&
      requiredBulkHeaders.every((header, idx) => normalizedHeaders[idx] === header);

    if (!hasExactOrder) {
      throw new Error(
        `CSV headers must be in this exact order: ${requiredBulkHeaders.join(', ')}`
      );
    }
  };

  const handleBulkFileUpload = async ({ file, onSuccess, onError }) => {
    const isCsv =
      file?.type === 'text/csv' ||
      file?.name?.toLowerCase().endsWith('.csv');
    if (!isCsv) {
      notification.error({
        message: 'Invalid file type',
        description: 'Please upload a .csv file.',
      });
      return;
    }

    try {
      const text = await file.text();
      validateBulkHeaderOrder(text);
      const parsedRows = parseBulkLeadInput(text);
      setBulkInput(text);
      setBulkFileName(file.name || 'uploaded.csv');
      setParsedBulkCount(parsedRows.length);
      notification.success({
        message: 'CSV loaded',
        description: `${parsedRows.length} leads are ready to import.`,
      });
      if (onSuccess) onSuccess('ok');
    } catch (error) {
      setBulkInput('');
      setBulkFileName('');
      setParsedBulkCount(0);
      notification.error({
        message: 'CSV validation failed',
        description: error.message || 'Please check CSV header order and data.',
      });
      if (onError) onError(error);
    }
  };

  const handleBulkCreate = async () => {
    try {
      const leads = parseBulkLeadInput(bulkInput);
      setIsBulkSubmitting(true);
      const response = await request.post({ entity: 'lead/bulk-create', jsonData: { leads } });
      setIsBulkSubmitting(false);

      if (!response?.success) {
        notification.error({
          message: translate('request_failed'),
          description: response?.message || 'Failed to create leads.',
        });
        return;
      }

      notification.success({
        message: translate('request_success'),
        description: response.message || `${leads.length} leads created.`,
      });
      setIsBulkCreateOpen(false);
      setBulkInput('');
      setBulkFileName('');
      setParsedBulkCount(0);
      reloadTable();
    } catch (error) {
      setIsBulkSubmitting(false);
      notification.error({
        message: 'Bulk import validation error',
        description: error.message || 'Please check CSV format.',
      });
    }
  };

  const handleDownloadSampleCsv = () => {
    const blob = new Blob([sampleBulkCsv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'bulk-leads-sample.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleBulkDelete = async () => {
    if (!selectedRowKeys.length) return;
    setIsBulkSubmitting(true);
    const response = await request.post({
      entity: 'lead/bulk-delete',
      jsonData: { ids: selectedRowKeys },
    });
    setIsBulkSubmitting(false);

    if (!response?.success) {
      notification.error({
        message: translate('request_failed'),
        description: response?.message || 'Failed to delete selected leads.',
      });
      return;
    }

    notification.success({
      message: translate('request_success'),
      description: response.message || 'Selected leads deleted.',
    });
    setSelectedRowKeys([]);
    reloadTable();
  };

  const openBulkAssignModal = () => {
    setIsBulkAssignOpen(true);
  };

  const openBulkUnassignModal = () => {
    setIsBulkUnassignOpen(true);
  };

  const handleBulkAssignSuccess = (response) => {
    const skippedCount = response.result?.skippedCount || 0;
    if (skippedCount > 0) {
      notification.warning({
        message: translate('request_success'),
        description: response.message || 'Some leads were not assigned.',
      });
    } else {
      notification.success({
        message: translate('request_success'),
        description: response.message || 'Leads assigned successfully.',
      });
    }
    setSelectedRowKeys([]);
    reloadTable();
  };

  const handleBulkUnassignSuccess = (response) => {
    const skippedCount = response.result?.skippedCount || 0;
    if (skippedCount > 0) {
      notification.warning({
        message: translate('request_success'),
        description: response.message || 'Some leads were not unassigned.',
      });
    } else {
      notification.success({
        message: translate('request_success'),
        description: response.message || 'Leads unassigned successfully.',
      });
    }
    setSelectedRowKeys([]);
    reloadTable();
  };

  const handleExportDispositions = async () => {
    setIsExportingDispositions(true);
    const dateSuffix = new Date().toISOString().slice(0, 10);
    const result = await request.downloadFile({
      entity: 'lead/export-dispositions',
      filename: `lead-dispositions-${dateSuffix}.xlsx`,
    });
    setIsExportingDispositions(false);

    if (!result?.success) {
      notification.error({
        message: translate('request_failed'),
        description: result?.message || 'Failed to export lead dispositions.',
      });
      return;
    }

    notification.success({
      message: 'Excel exported',
      description: 'Assigned leads with disposition data downloaded.',
    });
  };

  const rowSelection = useMemo(
    () =>
      isLeadBulkMode
        ? {
            selectedRowKeys,
            onChange: (keys) => setSelectedRowKeys(keys),
            preserveSelectedRowKeys: true,
            selections: [
              Table.SELECTION_ALL,
              Table.SELECTION_INVERT,
              Table.SELECTION_NONE,
              {
                key: 'unassigned-page',
                text: `Unassigned on this page (${unassignedOnPageIds.length})`,
                onSelect: () => setSelectedRowKeys(unassignedOnPageIds),
              },
              {
                key: 'assigned-page',
                text: `Assigned on this page (${assignedOnPageIds.length})`,
                onSelect: () => setSelectedRowKeys(assignedOnPageIds),
              },
            ],
          }
        : undefined,
    [assignedOnPageIds, isLeadBulkMode, selectedRowKeys, unassignedOnPageIds]
  );

  const bulkActionItems = useMemo(() => {
    if (!isLeadBulkMode) return [];
    return [
      {
        key: 'export',
        label: 'Export Dispositions',
        icon: <FileExcelOutlined />,
        disabled: isExportingDispositions,
      },
      { type: 'divider' },
      {
        key: 'bulk-add',
        label: 'Bulk Add Leads',
        icon: <UploadOutlined />,
        disabled: isBulkSubmitting || isExportingDispositions,
      },
      {
        key: 'bulk-assign',
        label: 'Assign to salesperson',
        icon: <TeamOutlined />,
        disabled: isBulkSubmitting,
      },
      {
        key: 'bulk-unassign',
        label: `Unassign from salesperson${selectedRowKeys.length ? ` (${selectedRowKeys.length})` : ''}`,
        icon: <UserDeleteOutlined />,
        disabled: isBulkSubmitting,
      },
      {
        key: 'bulk-delete',
        label: `Bulk Delete${selectedRowKeys.length ? ` (${selectedRowKeys.length})` : ''}`,
        danger: true,
        disabled: !selectedRowKeys.length || isBulkSubmitting,
      },
    ];
  }, [
    isLeadBulkMode,
    isBulkSubmitting,
    isExportingDispositions,
    selectedRowKeys.length,
  ]);

  const handleBulkActionMenu = ({ key }) => {
    switch (key) {
      case 'export':
        handleExportDispositions();
        break;
      case 'bulk-add':
        setIsBulkCreateOpen(true);
        break;
      case 'bulk-assign':
        openBulkAssignModal();
        break;
      case 'bulk-unassign':
        openBulkUnassignModal();
        break;
      case 'bulk-delete':
        handleBulkDelete();
        break;
      default:
        break;
    }
  };

  const listToolbar = isLeadBulkMode ? (
    <div className="crm-list-toolbar crm-list-toolbar--lead">
      <div className="crm-list-toolbar__controls-row">
        <Input
          className="crm-list-toolbar__search"
          allowClear
          size="middle"
          placeholder="Search name, email, phone…"
          value={listSearchQ}
          onChange={filterTable}
          prefix={<SearchOutlined className="crm-list-toolbar__search-icon" />}
        />
        <div className="crm-list-toolbar__controls-right">
          <LeadListFilters
            value={leadFilters}
            onChange={handleLeadFiltersChange}
            salespersonOptions={salespersonFilterOptions}
            showSalespersonFilter={showLeadSalespersonFilter}
            loadingSalespersons={isSalespersonFilterLoading}
          />
          <div className="crm-list-toolbar__view">
            <Select
              size="middle"
              className="crm-list-toolbar__sort"
              value={leadSortKey}
              onChange={handleLeadSortChange}
              options={leadSortOptions}
              popupMatchSelectWidth={false}
              suffixIcon={<SortAscendingOutlined />}
              aria-label="Sort leads"
            />
            <LeadPageSizeControl
              value={leadPageSize}
              onChange={handleLeadPageSizeChange}
              presets={leadPageSizeOptions}
            />
          </div>
          <Divider type="vertical" className="crm-list-toolbar__divider" />
          <div className="crm-list-toolbar__actions">
            <Tooltip title={translate('Refresh')}>
              <Button
                size="middle"
                icon={<RedoOutlined />}
                onClick={reloadTable}
                aria-label={translate('Refresh')}
              />
            </Tooltip>
            <Dropdown
              menu={{ items: bulkActionItems, onClick: handleBulkActionMenu }}
              trigger={['click']}
              disabled={isBulkSubmitting && isExportingDispositions}
            >
              <Button size="middle" loading={isBulkSubmitting || isExportingDispositions}>
                Bulk <DownOutlined />
              </Button>
            </Dropdown>
            <Button
              size="middle"
              className="crm-list-toolbar__unassign-btn"
              icon={<UserDeleteOutlined />}
              onClick={openBulkUnassignModal}
              disabled={isBulkSubmitting}
            >
              {selectedCount > 0 ? `Unassign (${selectedCount})` : 'Unassign'}
            </Button>
            <Button
              size="middle"
              type="primary"
              className="crm-list-toolbar__assign-btn"
              icon={<TeamOutlined />}
              onClick={openBulkAssignModal}
              disabled={isBulkSubmitting}
            >
              {selectedCount > 0 ? `Assign (${selectedCount})` : 'Assign'}
            </Button>
            {!disableAdd && (
              <AddNewItem config={config} type="default" className="crm-list-toolbar__add-btn" />
            )}
          </div>
        </div>
      </div>
    </div>
  ) : (
    <div className="crm-list-toolbar">
      <Input
        className="crm-list-toolbar__search"
        allowClear
        placeholder={translate('search')}
        value={listSearchQ}
        onChange={filterTable}
        prefix={<SearchOutlined className="crm-list-toolbar__search-icon" />}
      />
      <Space size={8} wrap className="crm-list-toolbar__actions">
        {isLeadList && (
          <>
            <LeadListFilters
              value={leadFilters}
              onChange={handleLeadFiltersChange}
              salespersonOptions={salespersonFilterOptions}
              showSalespersonFilter={showLeadSalespersonFilter}
              loadingSalespersons={isSalespersonFilterLoading}
            />
            <Select
              className="crm-list-toolbar__sort"
              value={leadSortKey}
              onChange={handleLeadSortChange}
              options={leadSortOptions}
              popupMatchSelectWidth={false}
              suffixIcon={<SortAscendingOutlined />}
              aria-label="Sort leads"
            />
            <LeadPageSizeControl
              value={leadPageSize}
              onChange={handleLeadPageSizeChange}
              presets={leadPageSizeOptions}
            />
          </>
        )}
        <Button icon={<RedoOutlined />} onClick={reloadTable}>
          {translate('Refresh')}
        </Button>
        {!disableAdd && <AddNewItem config={config} />}
      </Space>
    </div>
  );

  return (
    <>
      <PageHeader
        className={`crm-list-page-header${isLeadBulkMode ? ' crm-list-page-header--lead' : ''}`}
        onBack={() => window.history.back()}
        backIcon={<ArrowLeftOutlined />}
        title={DATATABLE_TITLE}
        ghost={false}
        extra={listToolbar}
        style={{
          padding: '20px 0px',
        }}
      ></PageHeader>

      {isLeadBulkMode && selectedCount > 0 ? (
        <div className="crm-lead-list-status">
          <Tag color="processing" className="crm-lead-list-status__selected">
            {selectedCount} lead{selectedCount === 1 ? '' : 's'} selected
          </Tag>
        </div>
      ) : null}

      <Table
        className="crm-data-table"
        columns={tableColumns}
        rowKey={(item) => item.id || item._id}
        dataSource={dataSource}
        rowSelection={rowSelection}
        pagination={tablePaginationConfig}
        loading={listIsLoading}
        onChange={handelDataTableLoad}
        scroll={{ x: true }}
        tableLayout="fixed"
      />
      {isLeadBulkMode && (
        <LeadBulkAssignModal
          open={isBulkAssignOpen}
          onClose={() => setIsBulkAssignOpen(false)}
          onSuccess={handleBulkAssignSuccess}
          selectedRowKeys={selectedRowKeys}
          dataSource={dataSource}
          listContext={listContext}
        />
      )}
      {isLeadBulkMode && (
        <LeadBulkUnassignModal
          open={isBulkUnassignOpen}
          onClose={() => setIsBulkUnassignOpen(false)}
          onSuccess={handleBulkUnassignSuccess}
          selectedRowKeys={selectedRowKeys}
          dataSource={dataSource}
          listContext={listContext}
        />
      )}
      {isLeadBulkMode && (
        <Modal
          title="Bulk Add Leads (CSV)"
          open={isBulkCreateOpen}
          onOk={handleBulkCreate}
          onCancel={() => {
            setIsBulkCreateOpen(false);
            setBulkInput('');
            setBulkFileName('');
            setParsedBulkCount(0);
          }}
          confirmLoading={isBulkSubmitting}
          okText="Create Leads"
        >
          <Upload
            accept=".csv"
            maxCount={1}
            showUploadList={false}
            customRequest={handleBulkFileUpload}
          >
            <Button icon={<UploadOutlined />}>Upload CSV</Button>
          </Upload>
          <Button style={{ marginLeft: 8 }} onClick={handleDownloadSampleCsv}>
            Download Sample CSV
          </Button>
          {bulkFileName && (
            <p style={{ marginTop: 8, marginBottom: 8 }}>
              <strong>File:</strong> {bulkFileName} ({parsedBulkCount} rows)
            </p>
          )}
          <p style={{ marginBottom: 8 }}>
            CSV headers must be in exact order:
            <code>{requiredBulkHeaders.join(',')}</code>
          </p>
          <Input.TextArea
            rows={10}
            value={bulkInput}
            onChange={(e) => setBulkInput(e.target.value)}
            placeholder={
              'name,company name,email,slab,service,source,contact number\nJohn Doe,Acme Realty,john@example.com,Premium,CRM Automation,Website,9876543210'
            }
          />
        </Modal>
      )}
    </>
  );
}
