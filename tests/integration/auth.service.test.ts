import { authService } from '@app/services/api/auth.service';
import { seedUser } from '../helpers/seed';
import { validRegisterPayload } from '../helpers/factories';

describe('authService.getUserByEmail', () => {
    it('omits the password by default', async () => {
        await seedUser();

        const user = await authService.getUserByEmail('jane.doe@example.com');

        expect(user).not.toBeNull();
        expect(user!.password).toBeUndefined();
    });

    it('includes the password hash when asked for it', async () => {
        await seedUser();

        const user = await authService.getUserByEmail('jane.doe@example.com', true);

        expect(user!.password).toMatch(/^\$2[aby]\$/);
        expect(user!.password).not.toBe(validRegisterPayload().password);
    });

    it.each([
        ['uppercase', 'JANE.DOE@EXAMPLE.COM'],
        ['surrounding whitespace', '  jane.doe@example.com  '],
        ['both', '  JANE.DOE@EXAMPLE.COM  ']
    ])('normalises an email with %s before looking it up', async (_label, email) => {
        const seeded = await seedUser();

        const user = await authService.getUserByEmail(email);

        expect(user!._id.toString()).toBe(seeded._id.toString());
    });

    it('returns null when no user matches', async () => {
        expect(await authService.getUserByEmail('nobody@example.com')).toBeNull();
    });

    it.each([[undefined], [true]])(
        'returns a hydrated document (selectPassword: %s)',
        async (selectPassword) => {
            await seedUser();

            const user = await authService.getUserByEmail('jane.doe@example.com', selectPassword);

            expect(typeof user!.getSignedJwtToken).toBe('function');
            expect(typeof user!.matchPassword).toBe('function');
        }
    );
});

describe('authService.matchPassword', () => {
    it('accepts the password the user registered with', async () => {
        await seedUser();
        const user = await authService.getUserByEmail('jane.doe@example.com', true);

        expect(await authService.matchPassword(user!, validRegisterPayload().password)).toBe(true);
    });

    it('rejects a wrong password', async () => {
        await seedUser();
        const user = await authService.getUserByEmail('jane.doe@example.com', true);

        expect(await authService.matchPassword(user!, 'WrongPassword!')).toBe(false);
    });

    it('rejects a password that differs only by case', async () => {
        await seedUser();
        const user = await authService.getUserByEmail('jane.doe@example.com', true);

        expect(await authService.matchPassword(user!, 'sup3rsecret!')).toBe(false);
    });
});
