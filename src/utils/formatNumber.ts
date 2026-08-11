import numbro from 'numbro';

export default (number: number): string => {
    return numbro(number).format({
        mantissa: 2,
        thousandSeparated: true,
        optionalMantissa: true
        
    });
};
