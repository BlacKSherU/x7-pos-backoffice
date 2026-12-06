import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarketingAutomationFormDrawer } from './MarketingAutomationFormDrawer';
import { toAutomation, welcomeEmail } from './marketing-automations-test-utils';

const automation = toAutomation(welcomeEmail);

afterEach(cleanup);

function renderEditor(onSubmit = vi.fn().mockResolvedValue(undefined), onClose = vi.fn()) {
  render(<MarketingAutomationFormDrawer automation={automation} onSubmit={onSubmit} onClose={onClose} />);
  return { onSubmit, onClose };
}

describe('MarketingAutomationFormDrawer — Historia 10: editor de la automatización', () => {
  it('precarga los campos (payload con sangría) y envía solo los que cambian', async () => {
    const { onSubmit } = renderEditor();
    expect(screen.getByRole('dialog', { name: 'Edit Welcome Email' })).toBeInTheDocument();
    expect(screen.getByLabelText('Name *')).toHaveValue('Welcome Email');
    expect(screen.getByLabelText('Trigger *')).toHaveValue('on_new_customer');
    expect(screen.getByLabelText('Action *')).toHaveValue('send_email');
    expect(screen.getByLabelText('Action payload (JSON)')).toHaveValue(
      '{\n  "template_id": 1,\n  "subject": "Welcome!"\n}',
    );

    await userEvent.clear(screen.getByLabelText('Name *'));
    await userEvent.type(screen.getByLabelText('Name *'), '  Welcome Series ');
    await userEvent.selectOptions(screen.getByLabelText('Trigger *'), 'on_order_paid');
    await userEvent.click(screen.getByRole('switch', { name: 'Active' }));
    fireEvent.change(screen.getByLabelText('Action payload (JSON)'), {
      target: { value: '{ "template_id": 2 }' },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Welcome Series',
      trigger: 'on_order_paid',
      active: false,
      actionPayload: '{"template_id":2}',
    });
  });

  it('vaciar el payload lo borra (actionPayload: null)', async () => {
    const { onSubmit } = renderEditor();
    await userEvent.clear(screen.getByLabelText('Action payload (JSON)'));
    await userEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(onSubmit).toHaveBeenCalledWith({ actionPayload: null });
  });

  it('valida nombre obligatorio y JSON del payload antes de enviar', async () => {
    const { onSubmit } = renderEditor();
    await userEvent.clear(screen.getByLabelText('Name *'));
    fireEvent.change(screen.getByLabelText('Action payload (JSON)'), { target: { value: '{template_id: 1}' } });
    await userEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    expect(screen.getByText('Name is required.')).toBeInTheDocument();
    expect(screen.getByText(/Action payload must be valid JSON/)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('sin cambios (el payload solo reformateado) cierra sin PUT', async () => {
    const { onSubmit, onClose } = renderEditor();
    fireEvent.change(screen.getByLabelText('Action payload (JSON)'), {
      target: { value: '{"template_id":1,"subject":"Welcome!"}' },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('muestra el error del back-end sin cerrar el panel', async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error('Action payload must be a valid JSON string'));
    const { onClose } = renderEditor(onSubmit);
    await userEvent.selectOptions(screen.getByLabelText('Action *'), 'send_sms');
    await userEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Action payload must be a valid JSON string');
    expect(onClose).not.toHaveBeenCalled();
  });
});
