import { Button, Result } from 'antd';

import useLanguage from '@/locale/useLanguage';

const About = () => {
  const translate = useLanguage();
  return (
    <Result
      status="info"
      title={'Propiox'}
      subTitle={translate('Do you need help on customize of this app')}
      extra={
        <>
          <p>
            Website : <a href="https://www.Propioxapp.com">www.Propioxapp.com</a>{' '}
          </p>
          <p>
            GitHub :{' '}
            <a href="https://github.com/Propiox/Propiox-erp-crm">
              https://github.com/Propiox/Propiox-erp-crm
            </a>
          </p>
          <Button
            type="primary"
            onClick={() => {
              window.open(`https://www.Propioxapp.com/contact-us/`);
            }}
          >
            {translate('Contact us')}
          </Button>
        </>
      }
    />
  );
};

export default About;

