import { BlankText } from '@/common/components/blank-text';
import { BlankRows } from '@/common/components/panel';
import { BlankTicket } from '@/common/components/ticket';
import {
  ORDER_COLUMNS,
  ORDER_TITLE_LOOK,
  ORDER_TOTAL_LOOK,
} from '@/modules/orders/constants/order-looks';

export const BlankOrder = () => (
  <div className={ORDER_COLUMNS}>
    <div>
      <p className={ORDER_TITLE_LOOK}>
        <BlankText width="4.5em" />
      </p>
      <p className="mt-4 flex min-h-11 items-center text-lg">
        <BlankText width="22ch" />
      </p>
      <p>
        <BlankText width="30ch" />
      </p>
      <p className={`mt-8 lg:mt-12 ${ORDER_TOTAL_LOOK}`}>
        <BlankText width="2.4em" />
      </p>
      <div className="mt-20 max-lg:hidden">
        <BlankRows rows={3} />
      </div>
    </div>
    <BlankTicket>
      <p className="leading-tight">
        <BlankText width="8ch" />
      </p>
      <p className="display mt-1 text-[1.625rem]">
        <BlankText width="5em" />
      </p>
    </BlankTicket>
  </div>
);
