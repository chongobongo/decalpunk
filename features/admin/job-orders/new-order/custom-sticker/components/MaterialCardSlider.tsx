// Material Card Slider - Component
// features\admin\job-orders\new-order\custom-sticker\components\MaterialCardSlider.tsx
// Fills the width it is given. The slider, a swipe, or the trackpad all scroll the cards.

"use client"
import { useRef, useState } from "react"
import * as Slider from "@radix-ui/react-slider"
import { MaterialCardCustomSticker } from "./MaterialCard"

type Material = {
    id: string
    material: string
    img: string
    finishes: { id: string; finish: string }[]
    price: number
}

export function MaterialCardSlider({
    materials,
    value,
    onChange,
}: {
    materials: Material[]
    value: string
    onChange: (id: string) => void
}) {
    const scrollRef = useRef<HTMLDivElement>(null)
    const [sliderValue, setSliderValue] = useState([0])

    // The slider moves the cards
    function handleSliderChange(val: number[]) {
        setSliderValue(val)
        if (scrollRef.current && val[0] !== undefined) {
            const maxScroll = scrollRef.current.scrollWidth - scrollRef.current.clientWidth
            scrollRef.current.scrollLeft = (val[0] / 100) * maxScroll
        }
    }

    // Swiping or scrolling the cards moves the slider
    function handleScroll() {
        const el = scrollRef.current
        if (!el) return
        const maxScroll = el.scrollWidth - el.clientWidth
        setSliderValue([maxScroll > 0 ? Math.round((el.scrollLeft / maxScroll) * 100) : 0])
    }

    return (
        <div className="flex w-full min-w-0 flex-col gap-3">
            <div
                ref={scrollRef}
                onScroll={handleScroll}
                className="flex flex-row gap-3 overflow-x-auto scroll-smooth pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
                {materials.map((item) => (
                    <div key={item.id} className="shrink-0">
                        <MaterialCardCustomSticker
                            material={{ id: item.id, header: item.material, image: item.img, price: item.price }}
                            onClick={() => onChange(item.id)}
                            selected={value === item.id}
                        />
                    </div>
                ))}
            </div>

            {materials.length > 0 && (
                <Slider.Root
                    value={sliderValue}
                    onValueChange={handleSliderChange}
                    min={0}
                    max={100}
                    step={1}
                    className="relative flex h-5 w-full items-center"
                >
                    <Slider.Track className="relative h-1 w-full rounded-full bg-gray-200">
                        <Slider.Range className="absolute h-full rounded-full bg-amber-500" />
                    </Slider.Track>
                    <Slider.Thumb
                        className="block h-4 w-4 rounded-full bg-amber-500 shadow hover:bg-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-400"
                        aria-label="Material scroll"
                    />
                </Slider.Root>
            )}
        </div>
    )
}
