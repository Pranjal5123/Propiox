import currency from 'currency.js';

import { useSelector } from 'react-redux';
import storePersist from '@/redux/storePersist';

import { selectMoneyFormat } from '@/redux/settings/selectors';

const useMoney = () => {
  const money_format_settings = useSelector(selectMoneyFormat);

  const money_format_state = money_format_settings
    ? money_format_settings
    : storePersist.get('settings')?.money_format_settings;

  const normalizedMoneyFormat = {
    currency_symbol: '₹',
    currency_code: 'INR',
    currency_position: money_format_state?.currency_position || 'before',
    decimal_sep: money_format_state?.decimal_sep || money_format_state?.decimal_separator || '.',
    thousand_sep: money_format_state?.thousand_sep || money_format_state?.thousand_separator || ',',
    cent_precision: Number(money_format_state?.cent_precision ?? 2),
    zero_format: money_format_state?.zero_format === true || money_format_state?.zero_format === 'true',
  };

  function currencyFormat({ amount, currency_code = normalizedMoneyFormat.currency_code }) {
    return currency(amount).dollars() > 0 || !normalizedMoneyFormat.zero_format
      ? currency(amount, {
          separator: normalizedMoneyFormat.thousand_sep,
          decimal: normalizedMoneyFormat.decimal_sep,
          symbol: '',
          precision: normalizedMoneyFormat.cent_precision,
        }).format()
      : 0 +
          currency(amount, {
            separator: normalizedMoneyFormat.thousand_sep,
            decimal: normalizedMoneyFormat.decimal_sep,
            symbol: '',
            precision: normalizedMoneyFormat.cent_precision,
          }).format();
  }

  function moneyFormatter({
    amount = 0,
    currency_code = normalizedMoneyFormat.currency_code,
    currency_symbol = normalizedMoneyFormat.currency_symbol,
  }) {
    return normalizedMoneyFormat.currency_position === 'before'
      ? currency_symbol + ' ' + currencyFormat({ amount, currency_code })
      : currencyFormat({ amount, currency_code }) + ' ' + currency_symbol;
  }

  function amountFormatter({ amount = 0, currency_code = normalizedMoneyFormat.currency_code }) {
    return currencyFormat({ amount: amount, currency_code });
  }

  function moneyRowFormatter({
    amount = 0,
    currency_code = normalizedMoneyFormat.currency_code,
    currency_symbol = normalizedMoneyFormat.currency_symbol,
  }) {
    return {
      props: {
        style: {
          textAlign: 'right',
          whiteSpace: 'nowrap',
          direction: 'ltr',
        },
      },
      children: (
        <>
          {normalizedMoneyFormat.currency_position === 'before'
            ? currency_symbol + ' ' + currencyFormat({ amount, currency_code })
            : currencyFormat({ amount, currency_code }) + ' ' + currency_symbol}
        </>
      ),
    };
  }

  return {
    moneyRowFormatter,
    moneyFormatter,
    amountFormatter,
    currency_symbol: normalizedMoneyFormat.currency_symbol,
    currency_code: normalizedMoneyFormat.currency_code,
    currency_position: normalizedMoneyFormat.currency_position,
    decimal_sep: normalizedMoneyFormat.decimal_sep,
    thousand_sep: normalizedMoneyFormat.thousand_sep,
    cent_precision: normalizedMoneyFormat.cent_precision,
    zero_format: normalizedMoneyFormat.zero_format,
  };
};

export default useMoney;
