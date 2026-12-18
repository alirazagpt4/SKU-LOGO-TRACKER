import { Box, Tooltip } from '@mui/material';
import { tokens } from '../theme/theme';

export default function StatusToggle({
    checked,
    disabled = false,
    pending = false,
    onChange,
    activeLabel = 'Active',
    inactiveLabel = 'Inactive',
}) {
    const label = checked ? activeLabel : inactiveLabel;

    return (
        <Tooltip disableInteractive title={`${label} — click to toggle`} placement="top">
            <span>
                <Box
                    component="button"
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    aria-label={label}
                    disabled={disabled || pending}
                    onClick={(e) => {
                        e.stopPropagation();
                        onChange?.(!checked);
                    }}
                    sx={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 0.65,
                        height: 24,
                        px: 0.75,
                        borderRadius: '999px',
                        border: `1px solid ${checked ? tokens.slate : tokens.lineStrong}`,
                        bgcolor: checked ? tokens.surfaceMuted : tokens.bg,
                        color: checked ? tokens.ink : tokens.inkSoft,
                        fontSize: 11,
                        fontWeight: 600,
                        lineHeight: 1,
                        cursor: disabled || pending ? 'default' : 'pointer',
                        opacity: pending ? 0.55 : disabled ? 0.7 : 1,
                        transition: 'background-color 150ms ease, border-color 150ms ease, color 150ms ease',
                        '&:hover': disabled || pending
                            ? undefined
                            : {
                                bgcolor: tokens.neutralTint,
                                borderColor: tokens.inkSoft,
                                color: tokens.ink,
                            },
                    }}
                >
                    <Box
                        component="span"
                        sx={{
                            width: 14,
                            height: 14,
                            borderRadius: '50%',
                            bgcolor: checked ? tokens.slate : tokens.inkFaint,
                            transform: checked ? 'translateX(1px)' : 'translateX(0)',
                            transition: 'transform 150ms ease, background-color 150ms ease',
                            flexShrink: 0,
                        }}
                    />
                    <Box component="span" sx={{ pr: 0.25, whiteSpace: 'nowrap' }}>
                        {pending ? '...' : label}
                    </Box>
                </Box>
            </span>
        </Tooltip>
    );
}
