import React, { type ReactNode } from 'react';

interface GenericMockProps {
  children?: ReactNode;
  [key: string]: unknown;
}

function makeMockComponent(displayName: string) {
  const Component = (props: GenericMockProps) =>
    React.createElement(displayName, props, props.children);
  Component.displayName = displayName;
  return Component;
}

export const HeroUINativeProvider = ({
  children,
  config,
}: {
  children?: ReactNode;
  config?: Record<string, unknown>;
}) => React.createElement('HeroUINativeProvider', { config }, children);

export const HeroUINativeProviderRaw = ({
  children,
  config,
}: {
  children?: ReactNode;
  config?: Record<string, unknown>;
}) => React.createElement('HeroUINativeProviderRaw', { config }, children);

export const PortalHost = makeMockComponent('PortalHost');

const ButtonRoot = makeMockComponent('HeroUIButton');
export const Button = Object.assign(ButtonRoot, {
  Label: makeMockComponent('HeroUIButtonLabel'),
});

const CardRoot = makeMockComponent('HeroUICard');
export const Card = Object.assign(CardRoot, {
  Header: makeMockComponent('HeroUICardHeader'),
  Body: makeMockComponent('HeroUICardBody'),
  Footer: makeMockComponent('HeroUICardFooter'),
  Title: makeMockComponent('HeroUICardTitle'),
  Description: makeMockComponent('HeroUICardDescription'),
});

export const Surface = makeMockComponent('HeroUISurface');

const ChipRoot = makeMockComponent('HeroUIChip');
export const Chip = Object.assign(ChipRoot, {
  Label: makeMockComponent('HeroUIChipLabel'),
});

const SwitchRoot = makeMockComponent('HeroUISwitch');
export const Switch = Object.assign(SwitchRoot, {
  Thumb: makeMockComponent('HeroUISwitchThumb'),
});

export const Input = makeMockComponent('HeroUIInput');
export const TextArea = makeMockComponent('HeroUITextArea');
export const TextField = makeMockComponent('HeroUITextField');
const LabelRoot = makeMockComponent('HeroUILabel');
export const Label = Object.assign(LabelRoot, {
  Text: makeMockComponent('HeroUILabelText'),
});
export const FieldError = makeMockComponent('HeroUIFieldError');
export const Description = makeMockComponent('HeroUIDescription');

const TabsRoot = makeMockComponent('HeroUITabs');
export const Tabs = Object.assign(TabsRoot, {
  List: makeMockComponent('HeroUITabsList'),
  Trigger: makeMockComponent('HeroUITabsTrigger'),
  Label: makeMockComponent('HeroUITabsLabel'),
  Indicator: makeMockComponent('HeroUITabsIndicator'),
  Content: makeMockComponent('HeroUITabsContent'),
});

const ListGroupRoot = makeMockComponent('HeroUIListGroup');
export const ListGroup = Object.assign(ListGroupRoot, {
  Item: makeMockComponent('HeroUIListGroupItem'),
  ItemPrefix: makeMockComponent('HeroUIListGroupItemPrefix'),
  ItemContent: makeMockComponent('HeroUIListGroupItemContent'),
  ItemTitle: makeMockComponent('HeroUIListGroupItemTitle'),
  ItemDescription: makeMockComponent('HeroUIListGroupItemDescription'),
  ItemSuffix: makeMockComponent('HeroUIListGroupItemSuffix'),
});

export const Spinner = makeMockComponent('HeroUISpinner');

const AlertRoot = makeMockComponent('HeroUIAlert');
export const Alert = Object.assign(AlertRoot, {
  Indicator: makeMockComponent('HeroUIAlertIndicator'),
  Content: makeMockComponent('HeroUIAlertContent'),
  Title: makeMockComponent('HeroUIAlertTitle'),
  Description: makeMockComponent('HeroUIAlertDescription'),
});

const LinkButtonRoot = makeMockComponent('HeroUILinkButton');
export const LinkButton = Object.assign(LinkButtonRoot, {
  Label: makeMockComponent('HeroUILinkButtonLabel'),
});

const PressableFeedbackRoot = makeMockComponent('HeroUIPressableFeedback');
export const PressableFeedback = Object.assign(PressableFeedbackRoot, {
  Scale: makeMockComponent('HeroUIPressableFeedbackScale'),
  Highlight: makeMockComponent('HeroUIPressableFeedbackHighlight'),
  Ripple: makeMockComponent('HeroUIPressableFeedbackRipple'),
});
