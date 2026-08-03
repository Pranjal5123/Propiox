import { useEffect, useState, useCallback } from 'react';
import {
  EyeOutlined,
  EditOutlined,
  DeleteOutlined,
  FilePdfOutlined,
  RedoOutlined,
  PlusOutlined,
  EllipsisOutlined,
  ArrowRightOutlined,
  ArrowLeftOutlined,
} from '@ant-design/icons';
import { Dropdown, Table, Button } from 'antd';
import { PageHeader } from '@ant-design/pro-layout';

import AutoCompleteAsync from '@/components/AutoCompleteAsync';
import { useSelector, useDispatch } from 'react-redux';
import useLanguage from '@/locale/useLanguage';
import { erp } from '@/redux/erp/actions';
import { selectListItems } from '@/redux/erp/selectors';
import { useErpContext } from '@/context/erp';
import { useNavigate } from 'react-router-dom';

import { DOWNLOAD_BASE_URL } from '@/config/serverApiConfig';
import { getRecordId } from '@/utils/recordId';
import {
  buildOrderBy,
  enhanceTableColumns,
  normalizeSorterField,
  resolveServerSortField,
} from '@/utils/tableColumns';

function AddNewItem({ config }) {
  const navigate = useNavigate();
  const { ADD_NEW_ENTITY, entity } = config;

  const handleClick = () => {
    navigate(`/${entity.toLowerCase()}/create`);
  };

  return (
    <Button onClick={handleClick} type="primary" icon={<PlusOutlined />}>
      {ADD_NEW_ENTITY}
    </Button>
  );
}

export default function DataTable({ config, extra = [] }) {
  const translate = useLanguage();
  let { entity, dataTableColumns, disableAdd = false, searchConfig } = config;

  const { DATATABLE_TITLE } = config;

  const { result: listResult, isLoading: listIsLoading } = useSelector(selectListItems);

  const { pagination, items: dataSource } = listResult;
  const [sortState, setSortState] = useState({ field: null, order: null });

  const { erpContextAction } = useErpContext();
  const { modal } = erpContextAction;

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
    {
      label: translate('Download'),
      key: 'download',
      icon: <FilePdfOutlined />,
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

  const navigate = useNavigate();

  const handleRead = (record) => {
    const recordId = getRecordId(record);
    dispatch(erp.currentItem({ data: record }));
    navigate(`/${entity}/read/${recordId}`);
  };
  const handleEdit = (record) => {
    const recordId = getRecordId(record);
    const data = { ...record };
    dispatch(erp.currentAction({ actionType: 'update', data }));
    navigate(`/${entity}/update/${recordId}`);
  };
  const handleDownload = (record) => {
    const recordId = getRecordId(record);
    window.open(`${DOWNLOAD_BASE_URL}${entity}/${entity}-${recordId}.pdf`, '_blank');
  };

  const handleDelete = (record) => {
    dispatch(erp.currentAction({ actionType: 'delete', data: record }));
    modal.open();
  };

  const handleRecordPayment = (record) => {
    dispatch(erp.currentItem({ data: record }));
    navigate(`/invoice/pay/${getRecordId(record)}`);
  };

  dataTableColumns = [
    ...dataTableColumns,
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
                case 'download':
                  handleDownload(record);
                  break;
                case 'delete':
                  handleDelete(record);
                  break;
                case 'recordPayment':
                  handleRecordPayment(record);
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

  const dispatch = useDispatch();

  const dispatchList = useCallback(
    (options) => {
      const mergedOptions = { page: 1, items: 10, ...(options || {}) };
      dispatch(erp.list({ entity, options: mergedOptions }));
    },
    [dispatch, entity]
  );

  const handelDataTableLoad = useCallback(
    (pagination, _filters, sorter) => {
      const isSortEvent = sorter && 'field' in sorter;
      const nextSort = isSortEvent
        ? {
            field: sorter.order ? normalizeSorterField(sorter.field) : null,
            order: sorter.order || null,
          }
        : sortState;

      if (isSortEvent) {
        setSortState(nextSort);
        if (sorter.order && !resolveServerSortField(sorter)) {
          return;
        }
      }

      const options = {
        page: pagination?.current || pagination?.page || 1,
        items: pagination?.pageSize || pagination?.items || 10,
      };

      const orderBy = buildOrderBy(
        isSortEvent ? sorter : { field: nextSort.field, order: nextSort.order }
      );
      if (orderBy) {
        options.orderBy = orderBy;
      }

      dispatchList(options);
    },
    [dispatchList, sortState]
  );

  const reloadTable = useCallback(() => {
    handelDataTableLoad(pagination, null, {
      field: sortState.field,
      order: sortState.order,
    });
  }, [handelDataTableLoad, pagination, sortState]);

  const tableColumns = enhanceTableColumns(dataTableColumns, { sortState });

  const dispatcher = () => {
    dispatchList({ page: 1, items: 10 });
  };

  useEffect(() => {
    const controller = new AbortController();
    dispatcher();
    return () => {
      controller.abort();
    };
  }, []);

  const filterTable = (value) => {
    const options = { equal: value, filter: searchConfig?.entity, page: 1, items: 10 };
    dispatchList(options);
  };

  const tablePaginationConfig = pagination
    ? {
        ...pagination,
        showSizeChanger: true,
      }
    : false;

  return (
    <>
      <PageHeader
        title={DATATABLE_TITLE}
        ghost={true}
        onBack={() => window.history.back()}
        backIcon={<ArrowLeftOutlined />}
        extra={[
          <AutoCompleteAsync
            key="search-auto-complete"
            entity={searchConfig?.entity}
            displayLabels={['name']}
            searchFields={'name'}
            onChange={filterTable}
            // redirectLabel={'Add New Client'}
            // withRedirect
            // urlToRedirect={'/customer'}
          />,
          <Button onClick={reloadTable} key="refresh-button" icon={<RedoOutlined />}>
            {translate('Refresh')}
          </Button>,

          !disableAdd && <AddNewItem config={config} key="add-new-item" />,
        ]}
        style={{
          padding: '20px 0px',
        }}
      ></PageHeader>

      <Table
        className="crm-data-table"
        columns={tableColumns}
        rowKey={(item) => getRecordId(item)}
        dataSource={dataSource}
        pagination={tablePaginationConfig}
        loading={listIsLoading}
        onChange={handelDataTableLoad}
        scroll={{ x: true }}
        tableLayout="fixed"
      />
    </>
  );
}
