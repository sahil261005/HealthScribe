import { useEffect, useRef, useState } from 'react';

// how big an element is in pixels, the charts need to know that
export const useWidth = () => {
    const ref = useRef(null);
    const [width, setWidth] = useState(0);
    const [height, setHeight] = useState(0);

    useEffect(() => {
        if (!ref.current) return;
        const observer = new ResizeObserver(([entry]) => {
            setWidth(entry.contentRect.width);
            setHeight(entry.contentRect.height);
        });
        observer.observe(ref.current);
        return () => observer.disconnect();
    }, []);

    return [ref, width, height];
};
